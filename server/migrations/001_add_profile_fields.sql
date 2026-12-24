-- Compatible with XAMPP MariaDB/MySQL: non-destructive ALTER TABLE ADD COLUMN statements.
ALTER TABLE users
  ADD COLUMN title VARCHAR(100) NULL,
  ADD COLUMN bio VARCHAR(500) NULL,
  ADD COLUMN avatar_filename VARCHAR(255) NULL;
