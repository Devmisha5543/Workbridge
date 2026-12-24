-- Compatible with XAMPP MariaDB/MySQL. Adds payment details, private proposal resume metadata, and notifications.
ALTER TABLE jobs
  ADD COLUMN payment_type ENUM('One-time', 'Hourly') NOT NULL DEFAULT 'One-time',
  ADD COLUMN estimated_hours DECIMAL(7, 2) NULL;

ALTER TABLE proposals
  ADD COLUMN resume_filename VARCHAR(255) NULL,
  ADD COLUMN resume_original_name VARCHAR(255) NULL,
  ADD COLUMN resume_size INT UNSIGNED NULL,
  ADD COLUMN resume_mime_type VARCHAR(100) NULL;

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
