CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('client', 'freelancer') NOT NULL,
  title VARCHAR(100) NULL,
  bio VARCHAR(500) NULL,
  avatar_filename VARCHAR(255) NULL,
  skills VARCHAR(255) NULL,
  portfolio_url VARCHAR(255) NULL,
  hourly_rate DECIMAL(10, 2) NULL,
  availability VARCHAR(20) NULL DEFAULT 'Available',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS client (
  user_id INT PRIMARY KEY,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS freelancer (
  user_id INT PRIMARY KEY,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS project (
  id INT AUTO_INCREMENT PRIMARY KEY,
  client_id INT NOT NULL,
  freelancer_id INT NOT NULL,
  title VARCHAR(150) NOT NULL,
  description TEXT,
  status ENUM('In Progress', 'Completed', 'Cancelled') NOT NULL DEFAULT 'In Progress',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (client_id) REFERENCES client(user_id) ON DELETE CASCADE,
  FOREIGN KEY (freelancer_id) REFERENCES freelancer(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS milestone (
  id INT AUTO_INCREMENT PRIMARY KEY,
  project_id INT NOT NULL,
  title VARCHAR(150) NOT NULL,
  description TEXT,
  amount DECIMAL(10, 2) NOT NULL CHECK (amount > 0),
  due_date DATE,
  status ENUM('Pending', 'Funded', 'Submitted', 'Approved', 'Revision Requested') NOT NULL DEFAULT 'Pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (project_id) REFERENCES project(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS escrow_payment (
  id INT AUTO_INCREMENT PRIMARY KEY,
  milestone_id INT NOT NULL UNIQUE,
  amount DECIMAL(10, 2) NOT NULL CHECK (amount > 0),
  status ENUM('Pending', 'Funded', 'Released', 'Refunded') NOT NULL DEFAULT 'Pending',
  funded_at DATETIME NULL,
  released_at DATETIME NULL,
  FOREIGN KEY (milestone_id) REFERENCES milestone(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS work_submission (
  id INT AUTO_INCREMENT PRIMARY KEY,
  milestone_id INT NOT NULL,
  freelancer_id INT NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  saved_filename VARCHAR(255) NOT NULL,
  file_size INT NOT NULL,
  notes TEXT,
  submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (milestone_id) REFERENCES milestone(id) ON DELETE CASCADE,
  FOREIGN KEY (freelancer_id) REFERENCES freelancer(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS time_entry (
  id INT AUTO_INCREMENT PRIMARY KEY,
  project_id INT NOT NULL,
  freelancer_id INT NOT NULL,
  hours DECIMAL(5, 2) NOT NULL CHECK (hours > 0),
  description VARCHAR(255) NOT NULL,
  work_date DATE NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (project_id) REFERENCES project(id) ON DELETE CASCADE,
  FOREIGN KEY (freelancer_id) REFERENCES freelancer(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS review (
  id INT AUTO_INCREMENT PRIMARY KEY,
  milestone_id INT NOT NULL,
  client_id INT NOT NULL,
  decision ENUM('Approved', 'Revision Requested') NOT NULL,
  feedback TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (milestone_id) REFERENCES milestone(id) ON DELETE CASCADE,
  FOREIGN KEY (client_id) REFERENCES client(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS jobs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  client_id INT NOT NULL,
  title VARCHAR(150) NOT NULL,
  description TEXT NOT NULL,
  category VARCHAR(60) NOT NULL,
  skills VARCHAR(255) NULL,
  budget_min DECIMAL(10, 2) NULL,
  budget_max DECIMAL(10, 2) NULL,
  payment_type ENUM('One-time', 'Hourly') NOT NULL DEFAULT 'One-time',
  estimated_hours DECIMAL(7, 2) NULL,
  deadline DATE NULL,
  status ENUM('Open', 'Hired', 'Closed') NOT NULL DEFAULT 'Open',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_jobs_status_created_at (status, created_at),
  INDEX idx_jobs_client_id (client_id),
  FOREIGN KEY (client_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS proposals (
  id INT AUTO_INCREMENT PRIMARY KEY,
  job_id INT NOT NULL,
  freelancer_id INT NOT NULL,
  cover_letter TEXT NOT NULL,
  proposed_amount DECIMAL(10, 2) NOT NULL,
  estimated_days INT UNSIGNED NOT NULL,
  resume_filename VARCHAR(255) NULL,
  resume_original_name VARCHAR(255) NULL,
  resume_size INT UNSIGNED NULL,
  resume_mime_type VARCHAR(100) NULL,
  status ENUM('Pending', 'Shortlisted', 'Accepted', 'Rejected') NOT NULL DEFAULT 'Pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_job_freelancer (job_id, freelancer_id),
  INDEX idx_proposals_freelancer_status (freelancer_id, status),
  FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE,
  FOREIGN KEY (freelancer_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  type VARCHAR(50) NOT NULL,
  title VARCHAR(150) NOT NULL,
  message VARCHAR(500) NOT NULL,
  link_type ENUM('job', 'project', 'milestone', 'proposal') NULL,
  link_id INT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_notifications_user_read_created (user_id, is_read, created_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
