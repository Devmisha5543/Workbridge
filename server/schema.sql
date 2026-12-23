CREATE DATABASE IF NOT EXISTS workbridge;
USE workbridge;
CREATE TABLE users (user_id INT AUTO_INCREMENT PRIMARY KEY, role ENUM('Client','Freelancer','Administrator') NOT NULL,
  full_name VARCHAR(100) NOT NULL, email VARCHAR(120) NOT NULL UNIQUE, password_hash VARCHAR(255) NOT NULL,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE, status ENUM('Active','Suspended') NOT NULL DEFAULT 'Active');
CREATE TABLE client (client_id INT AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL UNIQUE, profile_info TEXT,
  FOREIGN KEY (user_id) REFERENCES users(user_id));
CREATE TABLE freelancer (freelancer_id INT AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL UNIQUE, personal_info TEXT, skills TEXT, experience TEXT,
  FOREIGN KEY (user_id) REFERENCES users(user_id));
CREATE TABLE project (project_id INT AUTO_INCREMENT PRIMARY KEY, client_id INT NOT NULL, freelancer_id INT NULL, name VARCHAR(150) NOT NULL,
  description TEXT, requirements TEXT, due_date DATE, status ENUM('Open','In Progress','Completed') NOT NULL DEFAULT 'Open',
  FOREIGN KEY (client_id) REFERENCES client(client_id), FOREIGN KEY (freelancer_id) REFERENCES freelancer(freelancer_id));
CREATE TABLE milestone (milestone_id INT AUTO_INCREMENT PRIMARY KEY, project_id INT NOT NULL, description TEXT NOT NULL, due_date DATE NOT NULL,
  cost DECIMAL(10,2) NOT NULL, status ENUM('Not Started','In Progress','Completed') NOT NULL DEFAULT 'Not Started',
  FOREIGN KEY (project_id) REFERENCES project(project_id));
CREATE TABLE time_entry (time_entry_id INT AUTO_INCREMENT PRIMARY KEY, project_id INT NOT NULL, hours_worked DECIMAL(5,2) NOT NULL,
  work_description TEXT, entry_date DATE, FOREIGN KEY (project_id) REFERENCES project(project_id));
CREATE TABLE work_submission (submission_id INT AUTO_INCREMENT PRIMARY KEY, milestone_id INT NOT NULL, file_path VARCHAR(255) NOT NULL,
  uploaded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, status ENUM('Submitted','Approved','Changes Requested') NOT NULL DEFAULT 'Submitted',
  FOREIGN KEY (milestone_id) REFERENCES milestone(milestone_id));
CREATE TABLE review (review_id INT AUTO_INCREMENT PRIMARY KEY, submission_id INT NOT NULL, decision ENUM('Approved','Changes Requested') NOT NULL,
  comments TEXT, reviewed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (submission_id) REFERENCES work_submission(submission_id));
CREATE TABLE escrow_payment (payment_id INT AUTO_INCREMENT PRIMARY KEY, milestone_id INT NOT NULL UNIQUE, amount DECIMAL(10,2) NOT NULL,
  status ENUM('Waiting','Funded','Released','Refunded') NOT NULL DEFAULT 'Waiting',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, FOREIGN KEY (milestone_id) REFERENCES milestone(milestone_id));
