// File: backend/services/aiService.js
// MyData NG - AI/LLM Service for Privacy Policy Analysis

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages';

class AIService {
  
  /**
   * Analyze a privacy policy and generate compliance score + plain language summary
   * @param {string} policyText - The full privacy policy text
   * @param {string} organizationName - Name of the organization
   * @param {string} language - User's preferred language (en, yo, ig, ha, pidgin)
   * @returns {Object} Analysis results
   */
  async analyzePolicyWithClaude(policyText, organizationName, language = 'en') {
    try {
      const prompt = this.buildPolicyAnalysisPrompt(policyText, organizationName, language);
      
      const response = await fetch(ANTHROPIC_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': ANTHROPIC_API_KEY,
          'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({
          model: 'claude-sonnet-4-20250514',
          max_tokens: 4000,
          temperature: 0.3,
          messages: [
            {
              role: 'user',
              content: prompt
            }
          ]
        })
      });

      if (!response.ok) {
        throw new Error(`Claude API error: ${response.status}`);
      }

      const data = await response.json();
      const analysisText = data.content[0].text;
      
      // Parse the structured JSON response from Claude
      const analysis = this.parseClaudeResponse(analysisText);
      
      return {
        success: true,
        data: analysis
      };
      
    } catch (error) {
      console.error('AI Analysis Error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Build the prompt for Claude to analyze privacy policy
   */
  buildPolicyAnalysisPrompt(policyText, organizationName, language) {
    const languageNames = {
      en: 'English',
      yo: 'Yoruba',
      ig: 'Igbo',
      ha: 'Hausa',
      pidgin: 'Nigerian Pidgin'
    };

    return `You are an expert in Nigeria Data Protection Regulation (NDPR) compliance analysis. Analyze the following privacy policy for ${organizationName} and provide a comprehensive assessment.

PRIVACY POLICY TEXT:
${policyText}

NDPR COMPLIANCE REQUIREMENTS TO CHECK:
1. **Data Collection Transparency** (NDPR Article 2.1): Clear statement of what data is collected
2. **Purpose Limitation** (NDPR Article 2.2): Specific purposes for data processing
3. **Consent Requirements** (NDPR Article 2.3): Explicit consent mechanisms described
4. **Data Retention Period** (NDPR Article 2.4): Clear timeframes for data storage
5. **Third-Party Sharing** (NDPR Article 2.5): Disclosure of data sharing practices
6. **User Rights** (NDPR Article 2.6): Right to access, correct, delete data
7. **Security Measures** (NDPR Article 2.7): Data protection safeguards
8. **Breach Notification** (NDPR Article 3.1): Process for notifying users of breaches
9. **Data Portability** (NDPR Article 2.8): Ability to export user data
10. **Contact Information** (NDPR Article 4.1): Clear contact for privacy concerns

OUTPUT FORMAT:
Provide your analysis as a JSON object with the following structure:

{
  "complianceScore": <number 0-100>,
  "ndprCompliance": {
    "dataCollectionTransparency": {
      "score": <0-10>,
      "status": "compliant" | "partially_compliant" | "non_compliant",
      "findings": "Brief explanation",
      "recommendation": "Specific fix if needed"
    },
    // ... repeat for all 10 criteria above
  },
  "plainLanguageSummary": {
    "whatDataCollected": ["List of data types in simple terms"],
    "whyTheyNeedIt": "Simple explanation",
    "howLongTheyKeepIt": "Simple timeframe",
    "whoElseSeesIt": ["List of third parties"],
    "yourRights": ["List of user rights in simple terms"]
  },
  "riskFlags": [
    {
      "severity": "high" | "medium" | "low",
      "issue": "Description of concerning practice",
      "ndprArticle": "Article violated"
    }
  ],
  "strengths": ["List positive aspects"],
  "overallAssessment": "2-3 sentence summary for users",
  "translatedSummary": "Full summary translated to ${languageNames[language]}"
}

IMPORTANT:
- Be strict in compliance scoring - Nigerian users deserve protection
- Flag vague language as non-compliant
- Identify any predatory data practices
- The plainLanguageSummary should be understandable by someone with basic literacy
- If translating to Yoruba, Igbo, Hausa, or Pidgin, ensure cultural appropriateness
- Score should reflect genuine NDPR compliance, not just policy existence

Provide ONLY the JSON object, no other text.`;
  }

  /**
   * Parse Claude's JSON response
   */
  parseClaudeResponse(responseText) {
    try {
      // Remove markdown code blocks if present
      let cleanedText = responseText.trim();
      if (cleanedText.startsWith('```json')) {
        cleanedText = cleanedText.replace(/```json\n?/g, '').replace(/```\n?/g, '');
      }
      
      return JSON.parse(cleanedText);
    } catch (error) {
      console.error('Failed to parse Claude response:', error);
      throw new Error('AI returned invalid response format');
    }
  }

  /**
   * Generate consent request summary for users
   * @param {Object} consentRequest - The consent request details
   * @param {string} language - User's preferred language
   */
  async generateConsentSummary(consentRequest, language = 'en') {
    const prompt = `You are helping Nigerian citizens understand what data access they're being asked to approve.

CONSENT REQUEST DETAILS:
- Organization: ${consentRequest.organizationName}
- Data Requested: ${consentRequest.dataFields.join(', ')}
- Purpose: ${consentRequest.purpose}
- Duration: ${consentRequest.duration}
- Third-Party Sharing: ${consentRequest.thirdPartySharing ? 'Yes' : 'No'}

Generate a simple, honest summary in ${language === 'pidgin' ? 'Nigerian Pidgin' : language} that explains:
1. What data they want
2. Why they need it (in plain terms)
3. How long they'll keep it
4. Who else will see it
5. Any risks the user should know about

Keep it under 100 words. Be conversational but accurate. Output only the summary text.`;

    try {
      const response = await fetch(ANTHROPIC_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': ANTHROPIC_API_KEY,
          'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({
          model: 'claude-sonnet-4-20250514',
          max_tokens: 500,
          temperature: 0.5,
          messages: [{ role: 'user', content: prompt }]
        })
      });

      const data = await response.json();
      return data.content[0].text;
      
    } catch (error) {
      console.error('Consent summary generation error:', error);
      return 'Error generating summary. Please review the details carefully.';
    }
  }

  /**
   * Detect unusual data access patterns using AI
   * @param {Object} accessLogs - Recent access logs for a user
   * @param {Object} organizationProfile - Organization's typical behavior
   */
  async detectAnomalousAccess(accessLogs, organizationProfile) {
    const prompt = `You are monitoring data access patterns for suspicious behavior under NDPR compliance.

ORGANIZATION: ${organizationProfile.name}
TYPICAL ACCESS PATTERN:
- Average daily accesses: ${organizationProfile.avgDailyAccess}
- Typical data fields accessed: ${organizationProfile.typicalFields.join(', ')}
- Authorized third parties: ${organizationProfile.authorizedThirdParties.join(', ')}

RECENT ACCESS LOGS (last 7 days):
${JSON.stringify(accessLogs, null, 2)}

ANALYSIS REQUIRED:
1. Is the access frequency unusual?
2. Are they accessing data outside their consent scope?
3. Are there unauthorized third-party shares?
4. Any pattern suggesting data misuse?

Return JSON:
{
  "isAnomalous": true/false,
  "anomalyScore": <0-100>,
  "alerts": [
    {
      "severity": "high" | "medium" | "low",
      "type": "frequency" | "scope" | "unauthorized_sharing" | "timing",
      "description": "Clear explanation for user",
      "recommendation": "What user should do"
    }
  ],
  "summary": "One sentence for notification"
}

Output only JSON.`;

    try {
      const response = await fetch(ANTHROPIC_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': ANTHROPIC_API_KEY,
          'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({
          model: 'claude-sonnet-4-20250514',
          max_tokens: 1000,
          temperature: 0.2,
          messages: [{ role: 'user', content: prompt }]
        })
      });

      const data = await response.json();
      return this.parseClaudeResponse(data.content[0].text);
      
    } catch (error) {
      console.error('Anomaly detection error:', error);
      return { isAnomalous: false, error: true };
    }
  }

  /**
   * Generate NDPR compliance improvement suggestions for organizations
   * @param {Object} currentPolicy - Current privacy policy analysis
   * @param {string} industry - Organization's industry
   */
  async generateComplianceRecommendations(currentPolicy, industry) {
    const prompt = `You are an NDPR compliance consultant helping a ${industry} organization improve their privacy policy.

CURRENT COMPLIANCE SCORE: ${currentPolicy.complianceScore}/100

NON-COMPLIANT AREAS:
${JSON.stringify(currentPolicy.ndprCompliance, null, 2)}

Generate 5 prioritized recommendations with:
1. Specific NDPR article to address
2. Current gap
3. Exact text to add/change in policy
4. Expected compliance score improvement

Return JSON array:
[
  {
    "priority": 1-5,
    "ndprArticle": "Article number",
    "issue": "What's missing",
    "suggestedText": "Exact policy text to add",
    "implementation": "How to implement technically",
    "scoreImpact": "+10 points"
  }
]

Focus on highest-impact improvements first. Be specific and actionable.`;

    try {
      const response = await fetch(ANTHROPIC_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': ANTHROPIC_API_KEY,
          'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({
          model: 'claude-sonnet-4-20250514',
          max_tokens: 2000,
          temperature: 0.4,
          messages: [{ role: 'user', content: prompt }]
        })
      });

      const data = await response.json();
      return this.parseClaudeResponse(data.content[0].text);
      
    } catch (error) {
      console.error('Recommendations generation error:', error);
      return [];
    }
  }

  /**
   * Batch process multiple policies for enterprise clients
   * @param {Array} policies - Array of policy texts
   */
  async batchAnalyzePolicies(policies) {
    const results = [];
    
    // Process in batches of 5 to avoid rate limits
    for (let i = 0; i < policies.length; i += 5) {
      const batch = policies.slice(i, i + 5);
      const batchPromises = batch.map(policy => 
        this.analyzePolicyWithClaude(policy.text, policy.organizationName, 'en')
      );
      
      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults);
      
      // Rate limiting delay
      if (i + 5 < policies.length) {
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }
    
    return results;
  }
}

// Export singleton instance
module.exports = new AIService();