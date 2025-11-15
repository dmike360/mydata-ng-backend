// File Path: mydata-ng-backend/src/app.js
const express = require('express');
const cors = require('cors');
const logger = require('./utils/logger');

require('dotenv').config();

const app = express();

// ========== MIDDLEWARE ==========
app.use(cors({
  origin: ['http://localhost:3000', 'http://localhost:5000'],
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// ========== REQUEST LOGGING ==========
app.use((req, res, next) => {
  // Skip favicon and other asset requests
  if (req.path === '/favicon.ico' || req.path === '/manifest.json') {
    return res.status(404).send();
  }
  console.log(`\n📨 ${req.method} ${req.path}`);
  console.log('Body:', req.body);
  console.log('Query:', req.query);
  next();
});

// ========== HEALTH CHECK ==========
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'MyData NG API is running' });
});

// ========== DEBUG ENDPOINT ==========
app.get('/api/debug', (req, res) => {
  res.json({
    status: 'ok',
    nodeEnv: process.env.NODE_ENV,
    port: process.env.PORT || 5000,
    timestamp: new Date().toISOString()
  });
});

// ========== LOAD ROUTES SAFELY ==========
console.log('\n🔌 Loading routes...\n');

try {
  const authRoutes = require('./routes/authRoutes');
  app.use('/api/v1/auth', authRoutes);
  console.log('✅ Auth routes loaded at /api/v1/auth');
} catch (err) {
  console.error('❌ Failed to load auth routes:', err.message);
}

try {
  const dashboardRoutes = require('./routes/dashboardRoutes');
  app.use('/api/v1/dashboard', dashboardRoutes);
  console.log('✅ Dashboard routes loaded at /api/v1/dashboard');
} catch (err) {
  console.error('⚠️  Dashboard routes not found (optional)');
}

try {
  const organizationRoutes = require('./routes/organizationRoutes');
  app.use('/api/v1/organization', organizationRoutes);
  console.log('✅ Organization routes loaded at /api/v1/organization');
} catch (err) {
  console.error('⚠️  Organization routes not found (optional)');
}

console.log('\n');

// ========== POLICY ANALYSIS ENDPOINTS ==========
const Groq = require('groq-sdk');

// Validate Groq API key
if (!process.env.GROQ_API_KEY) {
  console.error('❌ GROQ_API_KEY not set in .env file');
} else {
  console.log('✅ Groq API configured');
}

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

// Single policy analysis - ACCEPT BOTH GET AND POST
app.post('/api/v1/analyze-policy', handlePolicyAnalysis);
app.get('/api/v1/analyze-policy', handlePolicyAnalysis);

async function handlePolicyAnalysis(req, res) {
  try {
    // Handle both GET (query params) and POST (body)
    const { organizationName, policyText } = req.method === 'GET' ? req.query : req.body;

    if (!organizationName || !policyText) {
      return res.status(400).json({
        error: 'Missing required fields',
        message: 'Both organizationName and policyText are required',
        received: { organizationName: !!organizationName, policyText: !!policyText }
      });
    }

    if (policyText.length < 100) {
      return res.status(400).json({
        error: 'Policy text too short',
        message: 'Please provide a more complete privacy policy text'
      });
    }

    const chatCompletion = await groq.chat.completions.create({
      messages: [
        {
          role: 'system',
          content: `You are an expert data privacy analyst specializing in Nigeria's NDPR (Nigeria Data Protection Regulation). 
          
Analyze privacy policies and provide clear, actionable insights for everyday users. 

CRITICAL: You MUST respond ONLY with valid JSON. No markdown, no explanations, just pure JSON.

Required JSON structure:
{
  "summary": "Brief overview in simple terms (2-3 sentences)",
  "ndprScore": 75,
  "dataCollected": ["Personal info", "Contact details", "Location data"],
  "retentionPeriod": "5 years or 'Not specified'",
  "thirdPartySharing": "Brief description of sharing practices",
  "safeToProceed": [{"item": "What's acceptable", "reason": "Why it's safe"}],
  "proceed_with_caution": [{"item": "What's questionable", "reason": "Why be careful", "recommendation": "What to do"}],
  "red_flags": [{"item": "Concerning practice", "risk": "What could go wrong", "action": "What user should do"}],
  "user_rights": ["Right to access", "Right to deletion"],
  "recommendations": ["Specific action 1", "Specific action 2"]
}`
        },
        {
          role: 'user',
          content: `Analyze this privacy policy for ${organizationName}:\n\n${policyText}`
        }
      ],
      model: 'llama-3.3-70b-versatile',
      temperature: 0.3,
      max_tokens: 2500
    });

    const analysisText = chatCompletion.choices[0].message.content;
    const cleanedText = analysisText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    const analysis = JSON.parse(cleanedText);

    res.json({
      ...analysis,
      metadata: {
        organizationName,
        analyzedAt: new Date().toISOString(),
        policyLength: policyText.length
      }
    });

  } catch (error) {
    logger.error(`Analysis Error: ${error.message}`);
    res.status(500).json({
      error: 'Analysis Failed',
      message: error.message
    });
  }
}

// Batch analysis
app.post('/api/v1/analyze-policies/batch', async (req, res) => {
  try {
    const { policies } = req.body;
    
    if (!Array.isArray(policies) || policies.length === 0) {
      return res.status(400).json({
        error: 'Invalid input',
        message: 'Provide an array of policies'
      });
    }

    if (policies.length > 5) {
      return res.status(400).json({
        error: 'Too many policies',
        message: 'Maximum 5 policies per batch'
      });
    }

    const results = await Promise.allSettled(
      policies.map(policy =>
        fetch(`http://localhost:${process.env.PORT || 5000}/api/v1/analyze-policy`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(policy)
        }).then(r => r.json())
      )
    );

    res.json({
      total: policies.length,
      successful: results.filter(r => r.status === 'fulfilled').length,
      failed: results.filter(r => r.status === 'rejected').length,
      results: results.map((r, idx) => ({
        organizationName: policies[idx].organizationName,
        status: r.status,
        data: r.status === 'fulfilled' ? r.value : null,
        error: r.status === 'rejected' ? r.reason?.message : null
      }))
    });

  } catch (error) {
    logger.error(`Batch error: ${error.message}`);
    res.status(500).json({
      error: 'Batch analysis failed',
      message: error.message
    });
  }
});

// Compare policies
app.post('/api/v1/compare-policies', async (req, res) => {
  try {
    const { policy1, policy2 } = req.body;

    if (!policy1?.policyText || !policy2?.policyText) {
      return res.status(400).json({
        error: 'Invalid policies',
        message: 'Each policy must have organizationName and policyText'
      });
    }

    const [analysis1, analysis2] = await Promise.all([
      groq.chat.completions.create({
        messages: [
          { role: 'system', content: 'Return ONLY valid JSON.' },
          { role: 'user', content: `Analyze: ${policy1.organizationName}\n\n${policy1.policyText}` }
        ],
        model: 'llama-3.3-70b-versatile',
        temperature: 0.3,
        max_tokens: 2000
      }),
      groq.chat.completions.create({
        messages: [
          { role: 'system', content: 'Return ONLY valid JSON.' },
          { role: 'user', content: `Analyze: ${policy2.organizationName}\n\n${policy2.policyText}` }
        ],
        model: 'llama-3.3-70b-versatile',
        temperature: 0.3,
        max_tokens: 2000
      })
    ]);

    const a1Text = analysis1.choices[0].message.content.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    const a2Text = analysis2.choices[0].message.content.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();

    const comparison = await groq.chat.completions.create({
      messages: [
        { role: 'system', content: 'Return ONLY valid JSON.' },
        { role: 'user', content: `Compare:\n\n${policy1.organizationName}: ${a1Text}\n\n${policy2.organizationName}: ${a2Text}` }
      ],
      model: 'llama-3.3-70b-versatile',
      temperature: 0.3,
      max_tokens: 1500
    });

    const compText = comparison.choices[0].message.content.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();

    res.json({
      policy1Analysis: JSON.parse(a1Text),
      policy2Analysis: JSON.parse(a2Text),
      comparison: JSON.parse(compText)
    });

  } catch (error) {
    logger.error(`Comparison error: ${error.message}`);
    res.status(500).json({
      error: 'Comparison failed',
      message: error.message
    });
  }
});

// ========== 404 HANDLER ==========
app.use((req, res) => {
  res.status(404).json({
    error: 'Not Found',
    message: `Route ${req.method} ${req.path} does not exist`,
    availableRoutes: [
      'GET /api/health',
      'GET /api/debug',
      'POST /api/v1/auth/login',
      'POST /api/v1/auth/register',
      'POST /api/v1/analyze-policy',
      'POST /api/v1/analyze-policies/batch',
      'POST /api/v1/compare-policies'
    ]
  });
});

// ========== ERROR HANDLER ==========
app.use((err, req, res, next) => {
  console.error('❌ Error:', err);
  logger.error(`Error: ${err.message}`);
  res.status(500).json({
    error: 'Internal Server Error',
    message: process.env.NODE_ENV === 'development' ? err.message : 'An error occurred'
  });
});

module.exports = app;