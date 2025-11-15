// File: backend/services/anomalyDetectionService.js
// Real-time AI-powered anomaly detection

const AccessLog = require('../models/AccessLog');
const Organization = require('../models/Organization');
const AnomalyAlert = require('../models/AnomalyAlert');
const aiService = require('./aiService');

class AnomalyDetectionService {
  
  /**
   * Analyze access pattern and detect anomalies
   * Called automatically after every data access
   */
  async analyzeAccessPattern(userId, organizationId, accessLog) {
    try {
      // Get recent access logs (last 7 days)
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      const recentLogs = await AccessLog.find({
        userId,
        organizationId,
        accessedAt: { $gte: sevenDaysAgo }
      }).sort({ accessedAt: -1 }).limit(100);

      // Get organization's typical behavior
      const organization = await Organization.findById(organizationId);
      if (!organization) return null;

      const orgProfile = {
        name: organization.name,
        avgDailyAccess: organization.metrics.avgDailyAccess || 5,
        typicalFields: organization.metrics.typicalDataFields || [],
        authorizedThirdParties: organization.authorizedThirdParties || []
      };

      // Quick check: Is today's access count unusual?
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      
      const todayAccessCount = recentLogs.filter(log => 
        new Date(log.accessedAt) >= todayStart
      ).length;

      // If access count is > 3x normal, trigger AI analysis
      if (todayAccessCount > orgProfile.avgDailyAccess * 3) {
        return await this.performAIAnalysis(userId, organizationId, recentLogs, orgProfile);
      }

      // Check for unauthorized field access
      const unauthorizedFields = accessLog.dataFieldsAccessed.filter(field => 
        !orgProfile.typicalFields.includes(field)
      );

      if (unauthorizedFields.length > 0) {
        return await this.createScopeAnomalyAlert(
          userId, 
          organizationId, 
          unauthorizedFields, 
          accessLog
        );
      }

      // Check for unusual timing (access between 11 PM - 5 AM)
      const accessHour = new Date(accessLog.accessedAt).getHours();
      if (accessHour >= 23 || accessHour <= 5) {
        return await this.createTimingAnomalyAlert(
          userId,
          organizationId,
          accessLog
        );
      }

      return null; // No anomaly detected
      
    } catch (error) {
      console.error('Anomaly detection error:', error);
      return null;
    }
  }

  /**
   * Perform full AI analysis using Claude
   */
  async performAIAnalysis(userId, organizationId, accessLogs, orgProfile) {
    try {
      const result = await aiService.detectAnomalousAccess(accessLogs, orgProfile);

      if (!result.isAnomalous) {
        return null;
      }

      // Create anomaly alert
      const alert = new AnomalyAlert({
        userId,
        organizationId,
        anomalyScore: result.anomalyScore,
        alerts: result.alerts,
        summary: result.summary,
        detectedAt: new Date(),
        userNotified: false,
        relatedAccessLogs: accessLogs.slice(0, 10).map(log => log._id)
      });

      await alert.save();

      // Send notification to user
      await this.notifyUser(userId, alert);

      return alert;
      
    } catch (error) {
      console.error('AI analysis error:', error);
      return null;
    }
  }

  /**
   * Create alert for scope violation
   */
  async createScopeAnomalyAlert(userId, organizationId, unauthorizedFields, accessLog) {
    const alert = new AnomalyAlert({
      userId,
      organizationId,
      anomalyScore: 75,
      alerts: [{
        severity: 'high',
        type: 'scope',
        description: `Organization accessed fields you didn't approve: ${unauthorizedFields.join(', ')}`,
        recommendation: 'Review your consent and consider revoking access immediately'
      }],
      summary: `Unauthorized field access detected`,
      detectedAt: new Date(),
      userNotified: false,
      relatedAccessLogs: [accessLog._id]
    });

    await alert.save();
    await this.notifyUser(userId, alert);

    return alert;
  }

  /**
   * Create alert for unusual timing
   */
  async createTimingAnomalyAlert(userId, organizationId, accessLog) {
    const alert = new AnomalyAlert({
      userId,
      organizationId,
      anomalyScore: 45,
      alerts: [{
        severity: 'medium',
        type: 'timing',
        description: `Data accessed at unusual hour: ${new Date(accessLog.accessedAt).toLocaleTimeString()}`,
        recommendation: 'Verify this access was legitimate. Most organizations access data during business hours.'
      }],
      summary: `Unusual access timing detected`,
      detectedAt: new Date(),
      userNotified: false,
      relatedAccessLogs: [accessLog._id]
    });

    await alert.save();
    await this.notifyUser(userId, alert);

    return alert;
  }

  /**
   * Notify user about anomaly
   */
  async notifyUser(userId, alert) {
    try {
      // In production, integrate with email/SMS service
      console.log(`🚨 Anomaly Alert for User ${userId}:`, alert.summary);
      
      // Mark as notified
      alert.userNotified = true;
      alert.notifiedAt = new Date();
      await alert.save();

      // TODO: Send email/SMS notification
      // await emailService.sendAnomalyAlert(userId, alert);
      
    } catch (error) {
      console.error('Notification error:', error);
    }
  }

  /**
   * Batch analyze all recent access logs (run as cron job)
   */
  async batchAnalyzeRecentAccess() {
    try {
      const oneDayAgo = new Date();
      oneDayAgo.setDate(oneDayAgo.getDate() - 1);

      // Get all unique user-org pairs from last 24 hours
      const recentAccess = await AccessLog.aggregate([
        {
          $match: {
            accessedAt: { $gte: oneDayAgo },
            wasAnomalous: { $ne: true }
          }
        },
        {
          $group: {
            _id: {
              userId: '$userId',
              organizationId: '$organizationId'
            },
            count: { $sum: 1 },
            latestLog: { $first: '$$ROOT' }
          }
        },
        {
          $match: {
            count: { $gte: 10 } // Only analyze if > 10 accesses
          }
        }
      ]);

      console.log(`Batch analyzing ${recentAccess.length} user-org pairs...`);

      for (const pair of recentAccess) {
        await this.analyzeAccessPattern(
          pair._id.userId,
          pair._id.organizationId,
          pair.latestLog
        );

        // Small delay to avoid rate limits
        await new Promise(resolve => setTimeout(resolve, 500));
      }

      console.log('Batch analysis complete');
      
    } catch (error) {
      console.error('Batch analysis error:', error);
    }
  }

  /**
   * Get anomaly statistics for dashboard
   */
  async getAnomalyStats(userId) {
    try {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const stats = await AnomalyAlert.aggregate([
        {
          $match: {
            userId: userId,
            detectedAt: { $gte: thirtyDaysAgo }
          }
        },
        {
          $group: {
            _id: null,
            totalAlerts: { $sum: 1 },
            avgAnomalyScore: { $avg: '$anomalyScore' },
            highSeverity: {
              $sum: {
                $cond: [
                  { $eq: [{ $arrayElemAt: ['$alerts.severity', 0] }, 'high'] },
                  1,
                  0
                ]
              }
            },
            mediumSeverity: {
              $sum: {
                $cond: [
                  { $eq: [{ $arrayElemAt: ['$alerts.severity', 0] }, 'medium'] },
                  1,
                  0
                ]
              }
            }
          }
        }
      ]);

      return stats[0] || {
        totalAlerts: 0,
        avgAnomalyScore: 0,
        highSeverity: 0,
        mediumSeverity: 0
      };
      
    } catch (error) {
      console.error('Stats error:', error);
      return null;
    }
  }
}

module.exports = new AnomalyDetectionService();