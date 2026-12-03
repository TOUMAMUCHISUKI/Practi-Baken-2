ALTER TABLE usuarios
  MODIFY COLUMN otpCode VARCHAR(60) NULL,
  ADD COLUMN otpAttempts INT NOT NULL DEFAULT 0;

UPDATE usuarios
SET otpCode = NULL,
    otpExpiresAt = NULL,
    otpAttempts = 0
WHERE otpCode IS NOT NULL;
