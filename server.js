const express = require('express');
const mongoose = require('mongoose');
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path');

// --- Setup ---
const app = express();
app.use(cors());
app.use(bodyParser.json({ limit: '50mb' })); // Increase limit for base64 images
app.use(bodyParser.urlencoded({ extended: true, limit: '50mb' }));

// --- Connect to MongoDB Atlas ---
// Make sure 'sahautsav224_db_user' and password 'DVUFRHbzbVkP22Qt' correspond to your Atlas Database User.
mongoose.connect(
  'mongodb+srv://sahautsav224_db_user:DVUFRHbzbVkP22Qt@cluster0.upph7a6.mongodb.net/userdb?retryWrites=true&w=majority',
  { useNewUrlParser: true, useUnifiedTopology: true }
);

// MongoDB connection event handlers
const db = mongoose.connection;
db.on('error', (err) => {
  console.error('MongoDB connection error:', err);
});

db.once('open', () => {
  console.log('Connected to MongoDB Atlas successfully!');
});

db.on('disconnected', () => {
  console.log('MongoDB disconnected');
});

// --- MongoDB Schema & Model ---
const userSchema = new mongoose.Schema({
  firstName: { type: String, required: true },
  lastName: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true }
});

const User = mongoose.model('User', userSchema);

// --- Report Schema & Model ---
const reportSchema = new mongoose.Schema({
  reportId: { type: String, required: true, unique: true },
  issueType: { type: String, required: true },
  priority: { type: String, required: true },
  description: { type: String, required: true },
  location: { type: String, required: true },
  userEmail: { type: String, required: true },
  status: { type: String, default: 'pending' },
  photo: { type: String }, // URL or base64 string
  latitude: { type: Number },
  longitude: { type: Number },
  date: { type: Date, default: Date.now }
});

const Report = mongoose.model('Report', reportSchema);

// --- Signup API ---
app.post('/api/signup', async (req, res) => {
  try {
    const { firstName, lastName, email, password } = req.body;
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ error: 'Email already exists' });
    }
    const user = new User({ firstName, lastName, email, password });
    await user.save();
    res.json({ success: true, message: 'User registered successfully!' });
  } catch (err) {
    res.status(500).json({ error: 'Signup failed' });
  }
});

// --- Login API ---
app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email, password });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    res.json({ success: true, user });
  } catch (err) {
    res.status(500).json({ error: 'Login failed' });
  }
});

// --- Submit Report API ---
app.post('/api/report', async (req, res) => {
  try {
    // Check MongoDB connection
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ error: 'Database connection not available. Please try again in a moment.' });
    }

    const { reportId, issueType, priority, description, location, userEmail, photo, latitude, longitude } = req.body;
    
    // Validate required fields
    if (!reportId || !issueType || !priority || !description || !location || !userEmail) {
      return res.status(400).json({ 
        error: 'Missing required fields',
        details: {
          reportId: !reportId,
          issueType: !issueType,
          priority: !priority,
          description: !description,
          location: !location,
          userEmail: !userEmail
        }
      });
    }

    const report = new Report({
      reportId,
      issueType,
      priority,
      description,
      location,
      userEmail,
      photo: photo || null, // Handle null photo
      latitude: latitude || null,
      longitude: longitude || null,
      status: 'pending'
    });

    await report.save();
    console.log('Report saved successfully:', reportId);
    res.json({ success: true, message: 'Report submitted successfully!', reportId });
  } catch (err) {
    console.error('Error saving report:', err);
    if (err.code === 11000) {
      return res.status(400).json({ error: 'Report ID already exists' });
    }
    res.status(500).json({ 
      error: 'Failed to submit report', 
      details: err.message,
      stack: process.env.NODE_ENV === 'development' ? err.stack : undefined
    });
  }
});

// --- Get All Reports API ---
app.get('/api/reports', async (req, res) => {
  try {
    const reports = await Report.find().sort({ date: -1 });
    res.json({ success: true, reports });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch reports' });
  }
});

// --- Get Reports by User Email ---
app.get('/api/reports/user/:email', async (req, res) => {
  try {
    const { email } = req.params;
    const reports = await Report.find({ userEmail: email }).sort({ date: -1 });
    res.json({ success: true, reports });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch user reports' });
  }
});

// --- Get Report by ID ---
app.get('/api/reports/:reportId', async (req, res) => {
  try {
    const { reportId } = req.params;
    const report = await Report.findOne({ reportId });
    if (!report) {
      return res.status(404).json({ error: 'Report not found' });
    }
    res.json({ success: true, report });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch report' });
  }
});

// --- Update Report Status ---
app.patch('/api/reports/:reportId', async (req, res) => {
  try {
    const { reportId } = req.params;
    const { status } = req.body;
    
    const report = await Report.findOneAndUpdate(
      { reportId },
      { status },
      { new: true }
    );
    
    if (!report) {
      return res.status(404).json({ error: 'Report not found' });
    }
    
    res.json({ success: true, report });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update report' });
  }
});

// --- Default Route ---
app.get('/', (req, res) => {
  res.send('Backend Server Running');
});

// --- Serve Static Files ---
app.use(express.static(path.join(__dirname, 'civic-issue-main', 'civic  issue', 'login_ signup')));

// --- Start Server ---
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log('Server started on port', PORT);
  console.log(`Access the application at http://localhost:${PORT}/home.html`);
});