-- ================================================================
-- SMART PARKING VEHICLE MANAGEMENT SYSTEM (PostgreSQL - LOWERCASE)
-- ================================================================

-- DROP OLD TABLES
DROP TABLE IF EXISTS entryexitlog CASCADE;
DROP TABLE IF EXISTS reservation CASCADE;
DROP TABLE IF EXISTS parkingslot CASCADE;
DROP TABLE IF EXISTS lottotalslot CASCADE;
DROP TABLE IF EXISTS vehicle CASCADE;
DROP TABLE IF EXISTS parkinglot CASCADE;
DROP TABLE IF EXISTS driver CASCADE;

-- DROP OLD ENUMS
DROP TYPE IF EXISTS vehicle_type CASCADE;
DROP TYPE IF EXISTS slot_status CASCADE;
DROP TYPE IF EXISTS reservation_status CASCADE;
DROP TYPE IF EXISTS payment_status_enum CASCADE;

-- ================================================================
-- ENUM TYPES
-- ================================================================

CREATE TYPE vehicle_type AS ENUM (
  'Two-Wheeler',
  'Four-Wheeler',
  'Heavy Vehicle'
);

CREATE TYPE slot_status AS ENUM (
  'Available',
  'Occupied',
  'Reserved'
);

CREATE TYPE reservation_status AS ENUM (
  'Pending',
  'Confirmed',
  'Cancelled',
  'Completed'
);

CREATE TYPE payment_status_enum AS ENUM (
  'Unpaid',
  'Paid'
);

-- ================================================================
-- DRIVER
-- ================================================================

CREATE TABLE driver (
  did SERIAL PRIMARY KEY,
  d_name VARCHAR(100) NOT NULL,
  phone VARCHAR(15) NOT NULL UNIQUE,
  email VARCHAR(100) NOT NULL UNIQUE
);

-- ================================================================
-- VEHICLE
-- ================================================================

CREATE TABLE vehicle (
  v_id SERIAL PRIMARY KEY,
  license_plate VARCHAR(20) NOT NULL UNIQUE,
  v_type vehicle_type NOT NULL,
  model VARCHAR(100) NOT NULL,
  vdid INT NOT NULL,

  CONSTRAINT fk_vehicle_driver
    FOREIGN KEY (vdid)
    REFERENCES driver(did)
    ON DELETE CASCADE
);

-- ================================================================
-- PARKING LOT
-- ================================================================

CREATE TABLE parkinglot (
  lot_id SERIAL PRIMARY KEY,
  lot_name VARCHAR(100) NOT NULL,
  address VARCHAR(255) NOT NULL
);

-- ================================================================
-- LOT TOTAL SLOT
-- ================================================================

CREATE TABLE lottotalslot (
  lot_id INT PRIMARY KEY,
  total_slot INT NOT NULL DEFAULT 0,

  CONSTRAINT fk_lot_slot
    FOREIGN KEY (lot_id)
    REFERENCES parkinglot(lot_id)
    ON DELETE CASCADE
);

-- ================================================================
-- PARKING SLOT
-- ================================================================

CREATE TABLE parkingslot (
  slot_id SERIAL PRIMARY KEY,
  s_type vehicle_type NOT NULL,
  statement slot_status NOT NULL DEFAULT 'Available',
  plot_id INT NOT NULL,

  CONSTRAINT fk_slot_lot
    FOREIGN KEY (plot_id)
    REFERENCES parkinglot(lot_id)
    ON DELETE CASCADE
);

-- ================================================================
-- RESERVATION
-- ================================================================

CREATE TABLE reservation (
  res_id SERIAL PRIMARY KEY,
  r_status reservation_status NOT NULL DEFAULT 'Pending',
  start_time TIMESTAMP NOT NULL,
  end_time TIMESTAMP NOT NULL,
  fee DECIMAL(10,2) DEFAULT 0.00,
  payment_status payment_status_enum DEFAULT 'Unpaid',

  r_slot_id INT NOT NULL,
  rd_id INT NOT NULL,

  CONSTRAINT fk_reservation_slot
    FOREIGN KEY (r_slot_id)
    REFERENCES parkingslot(slot_id)
    ON DELETE CASCADE,

  CONSTRAINT fk_reservation_driver
    FOREIGN KEY (rd_id)
    REFERENCES driver(did)
    ON DELETE CASCADE,

  CONSTRAINT chk_time
    CHECK (end_time > start_time)
);

-- ================================================================
-- ENTRY EXIT LOG
-- ================================================================

CREATE TABLE entryexitlog (
  log_id SERIAL PRIMARY KEY,
  entry_time TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  exit_time TIMESTAMP,
  fee DECIMAL(10,2) DEFAULT 0.00,
  payment_status payment_status_enum DEFAULT 'Unpaid',

  ev_id INT NOT NULL,
  e_slot_id INT NOT NULL,

  CONSTRAINT fk_log_vehicle
    FOREIGN KEY (ev_id)
    REFERENCES vehicle(v_id)
    ON DELETE CASCADE,

  CONSTRAINT fk_log_slot
    FOREIGN KEY (e_slot_id)
    REFERENCES parkingslot(slot_id)
    ON DELETE CASCADE
);

-- ================================================================
-- INDEXES
-- ================================================================

CREATE INDEX idx_vehicle_driver
ON vehicle(vdid);

CREATE INDEX idx_slot_lot
ON parkingslot(plot_id);

CREATE INDEX idx_slot_status
ON parkingslot(statement);

CREATE INDEX idx_reservation_slot
ON reservation(r_slot_id);

CREATE INDEX idx_reservation_driver
ON reservation(rd_id);

CREATE INDEX idx_log_vehicle
ON entryexitlog(ev_id);

CREATE INDEX idx_log_slot
ON entryexitlog(e_slot_id);

-- ================================================================
-- SAMPLE DATA
-- ================================================================

INSERT INTO driver (d_name, phone, email) VALUES
('Ayush Mishra', '9876543210', 'ayush@example.com'),
('Riya Sharma', '9123456789', 'riya@example.com'),
('Karan Mehta', '9988776655', 'karan@example.com'),
('Sneha Patel', '9000111222', 'sneha@example.com');

INSERT INTO vehicle (license_plate, v_type, model, vdid) VALUES
('MH12AB1234', 'Four-Wheeler', 'Honda City', 1),
('MH12CD5678', 'Two-Wheeler', 'Royal Enfield', 1),
('MH14EF9012', 'Four-Wheeler', 'Hyundai i20', 2),
('MH01GH3456', 'Heavy Vehicle', 'Tata Ace', 3),
('MH03IJ7890', 'Two-Wheeler', 'Honda Activa', 4);

INSERT INTO parkinglot (lot_name, address) VALUES
('Zone A - Main Block', '123 MG Road, Pune'),
('Zone B - West Wing', '45 FC Road, Pune'),
('Zone C - Market Area', '78 Market Street, Pune');

INSERT INTO lottotalslot (lot_id, total_slot) VALUES
(1, 10),
(2, 8),
(3, 6);

INSERT INTO parkingslot (s_type, statement, plot_id) VALUES
('Two-Wheeler', 'Available', 1),
('Two-Wheeler', 'Available', 1),
('Four-Wheeler', 'Available', 1),
('Four-Wheeler', 'Available', 1),
('Four-Wheeler', 'Available', 1),
('Heavy Vehicle', 'Available', 1),

('Two-Wheeler', 'Available', 2),
('Two-Wheeler', 'Available', 2),
('Four-Wheeler', 'Available', 2),
('Four-Wheeler', 'Available', 2),
('Heavy Vehicle', 'Available', 2),
('Heavy Vehicle', 'Available', 2),

('Two-Wheeler', 'Available', 3),
('Four-Wheeler', 'Available', 3),
('Four-Wheeler', 'Available', 3),
('Heavy Vehicle', 'Available', 3);

INSERT INTO reservation
(r_status, start_time, end_time, fee, payment_status, r_slot_id, rd_id)
VALUES
('Confirmed', '2026-05-10 09:00:00', '2026-05-10 11:00:00', 100.00, 'Paid', 3, 1),

('Pending', '2026-05-10 13:00:00', '2026-05-10 15:00:00', 40.00, 'Unpaid', 1, 2),

('Completed', '2026-05-09 10:00:00', '2026-05-09 12:00:00', 100.00, 'Paid', 4, 3),

('Cancelled', '2026-05-08 08:00:00', '2026-05-08 10:00:00', 0.00, 'Unpaid', 7, 4);

INSERT INTO entryexitlog
(entry_time, exit_time, fee, payment_status, ev_id, e_slot_id)
VALUES
('2026-05-09 10:05:00', '2026-05-09 12:10:00', 103.33, 'Paid', 1, 4),

('2026-05-10 09:02:00', NULL, 0.00, 'Unpaid', 1, 3),

('2026-05-10 08:00:00', '2026-05-10 09:30:00', 30.00, 'Paid', 3, 7);