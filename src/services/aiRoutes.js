// File: backend/routes/aiRoutes.js
// API endpoints for AI-powered features

const express = require('express');
const router = express.Router();
const aiService = require('../services/aiService');
const { authenticateToken, requireRole } = require('../middleware/auth');
const Policy = require('../models/Policy');
const Organization = require('../models/Organization');
const AccessLog = require('../models/AccessLog');

/**
 * POST /api/ai/analyze-policy
 * Analyze a privacy policy for NDPR compliance
 * Accessible by: Organizations
 */
router.post('/analyze-policy', authenticateToken, requireRole(['organization', 'admin']), async (req, res) => {
  try {
    const { policyText, organizationName, language = 'en' } = req.body;

    if (!policyText || !organizationName) {
      return res.status(400).json({
        success: false,
        error: 'Policy text and organization name are required'
      });
    }

    // Check if policy was recently analyzed (cache for 24 hours)
    const policyHash = require('crypto').createHash('md5').update(policyText).digest('hex');
    const cachedAnalysis = await Policy.findOne({
      policyHash,
      createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
    });

    if (cachedAnalysis) {
      return res.json({
        success: true,
        data: cachedAnalysis.analysis,
        cached: true
      });
    }

    // Perform AI analysis
    const result = await aiService.analyzePolicyWithClaude(policyText, organizationName, language);

    if (!result.success) {
      return res.status(500).json(result);
    }

    // Save analysis to database
    const policyDoc = new Policy({
      organizationId: req.user.organizationId,
      organizationName,
      policyText,
      policyHash,
      analysis: result.data,
      language,
      analyzedAt: new Date()
    });

    await policyDoc.save();

    res.json({
      success: true,
      data: result.data,
      cached: false
    });

  } catch (error) {
    console.error('Policy analysis error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to analyze policy'
    });
  }
});

/**
 * POST /api/ai/consent-summary
 * Generate plain language summary of consent request
 * Accessible by: Users
 */
router.post('/consent-summary', authenticateToken, async (req, res) => {
  try {
    const { consentRequest, language = 'en' } = req.body;

    if (!consentRequest) {
      return res.status(400).json({
        success: false,
        error: 'Consent request details are required'
      });
    }

    const summary = await aiService.generateConsentSummary(consentRequest, language);

    res.json({
      success: true,
      data: {
        summary,
        language,
        generatedAt: new Date()
      }
    });

  } catch (error) {
    console.error('Consent summary error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to generate consent summary'
    });
  }
});

/**
 * GET /api/ai/detect-anomalies/:organizationId
 * Detect unusual data access patterns
 * Accessible by: Users, Admin
 */
router.get('/detect-anomalies/:organizationId', authenticateToken, async (req, res) => {
  try {
    const { organizationId } = req.params;
    const userId = req.user.userId;

    // Get recent access logs for this user-organization pair
    const accessLogs = await AccessLog.find({
      userId,
      organizationId,
      createdAt: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } // Last 7 days
    }).sort({ createdAt: -1 }).limit(100);

    // Get organization's typical access pattern
    const organization = await Organization.findById(organizationId);
    if (!organization) {
      return res.status(404).json({
        success: false,
        error: 'Organization not found'
      });
    }

    const organizationProfile = {
      name: organization.name,
      avgDailyAccess: organization.metrics.avgDailyAccess || 5,
      typicalFields: organization.metrics.typicalDataFields || [],
      authorizedThirdParties: organization.authorizedThirdParties || []
    };

    // Perform AI anomaly detection
    const anomalyResult = await aiService.detectAnomalousAccess(accessLogs, organizationProfile);

    // If anomalies detected, log alert
    if (anomalyResult.isAnomalous) {
      // Send notification to user
      // (Implementation depends on notification system)
      console.log(`Anomaly detected for user ${userId} with org ${organizationId}`);
    }

    res.json({
      success: true,
      data: anomalyResult
    });

  } catch (error) {
    console.error('Anomaly detection error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to detect anomalies'
    });
  }
});

/**
 * POST /api/ai/compliance-recommendations
 * Get AI-powered recommendations to improve NDPR compliance
 * Accessible by: Organizations
 */
router.post('/compliance-recommendations', authenticateToken, requireRole(['organization', 'admin']), async (req, res) => {
  try {
    const { policyId, industry } = req.body;

    if (!policyId) {
      return res.status(400).json({
        success: false,
        error: 'Policy ID is required'
      });
    }

    // Get current policy analysis
    const policy = await Policy.findById(policyId);
    if (!policy) {
      return res.status(404).json({
        success: false,
        error: 'Policy not found'
      });
    }

    // Generate recommendations
    const recommendations = await aiService.generateComplianceRecommendations(
      policy.analysis,
      industry || 'general'
    );

    res.json({
      success: true,
      data: {
        currentScore: policy.analysis.complianceScore,
        recommendations,
        potentialScore: policy.analysis.complianceScore + recommendations.reduce((sum, rec) => 
          sum + parseInt(rec.scoreImpact.replace(/\D/g, '')), 0
        )
      }
    });

  } catch (error) {
    console.error('Recommendations generation error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to generate recommendations'
    });
  }
});

/**
 * POST /api/ai/batch-analyze
 * Batch analyze multiple policies (Enterprise feature)
 * Accessible by: Organizations with Enterprise plan
 */
router.post('/batch-analyze', authenticateToken, requireRole(['organization']), async (req, res) => {
  try {
    const { policies } = req.body;

    // Check if organization has enterprise plan
    const organization = await Organization.findById(req.user.organizationId);
    if (organization.plan !== 'enterprise') {
      return res.status(403).json({
        success: false,
        error: 'Batch analysis is only available for Enterprise customers'
      });
    }

    if (!Array.isArray(policies) || policies.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Policies array is required'
      });
    }

    if (policies.length > 50) {
      return res.status(400).json({
        success: false,
        error: 'Maximum 50 policies per batch'
      });
    }

    const results = await aiService.batchAnalyzePolicies(policies);

    res.json({
      success: true,
      data: {
        totalAnalyzed: results.length,
        results,
        averageComplianceScore: results.reduce((sum, r) => 
          sum + (r.data?.complianceScore || 0), 0
        ) / results.length
      }
    });

  } catch (error) {
    console.error('Batch analysis error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to batch analyze policies'
    });
  }
});

/**
 * GET /api/ai/policy-comparison/:policyId1/:policyId2
 * Compare two privacy policies (for users choosing between services)
 * Accessible by: Users
 */
router.get('/policy-comparison/:policyId1/:policyId2', authenticateToken, async (req, res) => {
  try {
    const { policyId1, policyId2 } = req.params;

    const [policy1, policy2] = await Promise.all([
      Policy.findById(policyId1),
      Policy.findById(policyId2)
    ]);

    if (!policy1 || !policy2) {
      return res.status(404).json({
        success: false,
        error: 'One or both policies not found'
      });
    }

    const comparison = {
      organization1: {
        name: policy1.organizationName,
        complianceScore: policy1.analysis.complianceScore,
        dataCollected: policy1.analysis.plainLanguageSummary.whatDataCollected,
        retentionPeriod: policy1.analysis.plainLanguageSummary.howLongTheyKeepIt,
        thirdPartySharing: policy1.analysis.plainLanguageSummary.whoElseSeesIt
      },
      organization2: {
        name: policy2.organizationName,
        complianceScore: policy2.analysis.complianceScore,
        dataCollected: policy2.analysis.plainLanguageSummary.whatDataCollected,
        retentionPeriod: policy2.analysis.plainLanguageSummary.howLongTheyKeepIt,
        thirdPartySharing: policy2.analysis.plainLanguageSummary.whoElseSeesIt
      },
      recommendation: policy1.analysis.complianceScore > policy2.analysis.complianceScore 
        ? policy1.organizationName 
        : policy2.organizationName,
      scoreDifference: Math.abs(policy1.analysis.complianceScore - policy2.analysis.complianceScore)
    };

    res.json({
      success: true,
      data: comparison
    });

  } catch (error) {
    console.error('Policy comparison error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to compare policies'
    });
  }
});

module.exports = router;