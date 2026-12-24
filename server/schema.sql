CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('client', 'freelancer') NOT NULL,
  title VARCHAR(100) NULL,
  bio VARCHAR(500) NULL,
  avatar_filename VARCHAR(255) NULL,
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
