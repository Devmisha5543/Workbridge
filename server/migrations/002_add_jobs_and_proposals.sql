-- Compatible with XAMPP MariaDB/MySQL. Adds nullable profile fields and new cascading job tables.
ALTER TABLE users
  ADD COLUMN skills VARCHAR(255) NULL,
  ADD COLUMN portfolio_url VARCHAR(255) NULL,
  ADD COLUMN hourly_rate DECIMAL(10, 2) NULL,
  ADD COLUMN availability VARCHAR(20) NULL DEFAULT 'Available';

CREATE TABLE IF NOT EXISTS jobs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  client_id INT NOT NULL,
  title VARCHAR(150) NOT NULL,
  description TEXT NOT NULL,
  category VARCHAR(60) NOT NULL,
  skills VARCHAR(255) NULL,
  budget_min DECIMAL(10, 2) NULL,
  budget_max DECIMAL(10, 2) NULL,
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
  status ENUM('Pending', 'Shortlisted', 'Accepted', 'Rejected') NOT NULL DEFAULT 'Pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_job_freelancer (job_id, freelancer_id),
  INDEX idx_proposals_freelancer_status (freelancer_id, status),
  FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE,
  FOREIGN KEY (freelancer_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
