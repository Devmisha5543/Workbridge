const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const app = express();

app.use(express.json()); //parse req in json form

app.get('/api/health', (req, res) => { //get request route
    res.json({ ok: true, message: 'API running'})
});

app.post('/api/register', (req, res) =>{
    const {name, email, password, role } = req.body || {};

    if(!name || !email || !password || !role){
        return res.status(400).json({error: 'Please fill all the required forms'});
    }//ignored the role if statement cuz the user chooses from the two options, it's not custom
    if(password.length < 8){
        return res.status(400).json({error: 'Password must be at least 8 character'})
    }

    return res.status(201).json({
        message: 'Valid input',
        user:{
            name: name.trim(),
            email: email.trim().toLowerCase(),
            role,
        },
    });
    });
app.post('/api/login', (req, res) => {
  const { email, password } = req.body || {};

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  return res.status(200).json({
    message: 'Login input valid',
    email: email.trim().toLowerCase(),
  });
});

const uploadDir = path.join(__dirname, 'uploads'); //Automatic upload
fs.mkdirSync(uploadDir, { recursive: true });

const ALLOWED_EXTENSIONS = ['.pdf', '.zip', '.docx', '.txt', '.png', '.jpg', '.jpeg']; //Allow these kind of file

const storage = multer.diskStorage({ //where the uploaded files go and are named
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
    cb(null, safeName);
  },
});

function fileFilter(req, file, cb) { //rejects diallowed file types
  const ext = path.extname(file.originalname).toLowerCase();
  if (ALLOWED_EXTENSIONS.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error('Only PDF, ZIP, DOCX, TXT, PNG, or JPG files are allowed'));
  }
}

const upload = multer({ // combine storage, filter, and limit sze to 10MB
  storage,
  fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 },
});

app.post('/api/milestones/:id/submissions', (req, res) => { //Unfinished/mysql and upload endpoint
  upload.single('file')(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'File must be 10 MB or smaller' });
      }
      return res.status(400).json({ error: err.message });
    }
    if (err) {
      return res.status(400).json({ error: err.message });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Please attach a file' });
    }

    return res.status(201).json({
      message: 'File uploaded',
      milestoneId: Number(req.params.id),
      originalName: req.file.originalname,
      savedAs: req.file.filename,
      size: req.file.size,
    });
  });
});




app.listen(3000, () => {
    console.log('Server running okay on 3000');
});