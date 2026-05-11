const express = require("express");
const cors = require("cors");
const path = require("path");
require("dotenv").config();

const pool = require("./db"); // pg.Pool pointed at Supabase
const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ============================================================
// FEE RATES (₹/hour)
// ============================================================
const RATE = { "Two-Wheeler": 20, "Four-Wheeler": 50, "Heavy Vehicle": 100 };

function calcFee(slotType, startTime, endTime) {
  const hrs = (new Date(endTime) - new Date(startTime)) / 3600000;
  return parseFloat(((RATE[slotType] || 50) * Math.max(hrs, 0)).toFixed(2));
}

// ============================================================
// DASHBOARD STATS
// ============================================================
app.get("/api/dashboard/stats", async (req, res) => {
  try {
    const {
      rows: [driversRow],
    } = await pool.query("SELECT COUNT(*) AS c FROM driver");
    const {
      rows: [vehiclesRow],
    } = await pool.query("SELECT COUNT(*) AS c FROM vehicle");
    const {
      rows: [slotsRow],
    } = await pool.query("SELECT COUNT(*) AS c FROM parkingslot");
    const {
      rows: [availableRow],
    } = await pool.query(
      "SELECT COUNT(*) AS c FROM parkingslot WHERE statement='Available'",
    );
    const {
      rows: [occupiedRow],
    } = await pool.query(
      "SELECT COUNT(*) AS c FROM parkingslot WHERE statement='Occupied'",
    );
    const {
      rows: [reservedRow],
    } = await pool.query(
      "SELECT COUNT(*) AS c FROM parkingslot WHERE statement='Reserved'",
    );
    const {
      rows: [activeResRow],
    } = await pool.query(
      "SELECT COUNT(*) AS c FROM reservation WHERE r_status IN ('Pending','Confirmed')",
    );
    const {
      rows: [logsRow],
    } = await pool.query("SELECT COUNT(*) AS c FROM entryexitlog");
    const {
      rows: [revenueRow],
    } = await pool.query(
      "SELECT COALESCE(SUM(fee),0) AS total FROM reservation WHERE payment_status='Paid'",
    );

    const { rows: slotTypes } = await pool.query(`
      SELECT s_type, COUNT(*) AS total,
        SUM(CASE WHEN statement='Available' THEN 1 ELSE 0 END) AS available
      FROM parkingslot GROUP BY s_type
    `);

    const { rows: lotOccupancy } = await pool.query(`
      SELECT pl.lot_name, lts.total_slot,
        SUM(CASE WHEN ps.statement != 'Available' THEN 1 ELSE 0 END) AS occupied
      FROM parkinglot pl
      JOIN lottotalslot lts ON lts.lot_id = pl.lot_id
      JOIN parkingslot  ps  ON ps.plot_id = pl.lot_id
      GROUP BY pl.lot_id, pl.lot_name, lts.total_slot
    `);

    const { rows: recentRes } = await pool.query(`
      SELECT r.res_id, d.d_name, ps.slot_id, r.r_status,
             r.start_time, r.end_time, r.fee, r.payment_status
      FROM reservation r
      JOIN driver      d  ON d.did      = r.rd_id
      JOIN parkingslot ps ON ps.slot_id = r.r_slot_id
      ORDER BY r.res_id DESC LIMIT 5
    `);

    res.json({
      drivers: driversRow.c,
      vehicles: vehiclesRow.c,
      slots: slotsRow.c,
      available: availableRow.c,
      occupied: occupiedRow.c,
      reserved: reservedRow.c,
      activeReservations: activeResRow.c,
      logs: logsRow.c,
      revenue: revenueRow.total,
      slotTypes,
      lotOccupancy,
      recentReservations: recentRes,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// DRIVERS
// ============================================================
app.get("/api/drivers", async (req, res) => {
  try {
    const { rows } = await pool.query("SELECT * FROM driver ORDER BY did");
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/drivers", async (req, res) => {
  const { D_name, Phone, Email } = req.body;
  if (!D_name || !Phone || !Email)
    return res.status(400).json({ error: "All fields required" });
  try {
    const { rows } = await pool.query(
      "INSERT INTO driver (d_name, phone, email) VALUES ($1,$2,$3) RETURNING did",
      [D_name, Phone, Email],
    );
    res.status(201).json({ Did: rows[0].did, D_name, Phone, Email });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put("/api/drivers/:id", async (req, res) => {
  const { D_name, Phone, Email } = req.body;
  try {
    await pool.query(
      "UPDATE driver SET d_name=$1, phone=$2, email=$3 WHERE did=$4",
      [D_name, Phone, Email, req.params.id],
    );
    res.json({ message: "Updated" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete("/api/drivers/:id", async (req, res) => {
  try {
    await pool.query("DELETE FROM driver WHERE did=$1", [req.params.id]);
    res.json({ message: "Deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// VEHICLES
// ============================================================
app.get("/api/vehicles", async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT v.*, d.d_name FROM vehicle v
      JOIN driver d ON d.did = v.vdid ORDER BY v.v_id
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/vehicles", async (req, res) => {
  const { License_Plate, V_type, Model, VDid } = req.body;
  if (!License_Plate || !V_type || !Model || !VDid)
    return res.status(400).json({ error: "All fields required" });
  try {
    const { rows } = await pool.query(
      "INSERT INTO vehicle (license_plate, v_type, model, vdid) VALUES ($1,$2,$3,$4) RETURNING v_id",
      [License_Plate, V_type, Model, VDid],
    );
    res
      .status(201)
      .json({ V_id: rows[0].v_id, License_Plate, V_type, Model, VDid });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put("/api/vehicles/:id", async (req, res) => {
  const { License_Plate, V_type, Model, VDid } = req.body;
  try {
    await pool.query(
      "UPDATE vehicle SET license_plate=$1, v_type=$2, model=$3, vdid=$4 WHERE v_id=$5",
      [License_Plate, V_type, Model, VDid, req.params.id],
    );
    res.json({ message: "Updated" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete("/api/vehicles/:id", async (req, res) => {
  try {
    await pool.query("DELETE FROM vehicle WHERE v_id=$1", [req.params.id]);
    res.json({ message: "Deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// PARKING LOTS
// ============================================================
app.get("/api/lots", async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT pl.*, lts.total_slot,
        SUM(CASE WHEN ps.statement='Available' THEN 1 ELSE 0 END) AS available_count,
        COUNT(ps.slot_id) AS slot_count
      FROM parkinglot pl
      LEFT JOIN lottotalslot lts ON lts.lot_id = pl.lot_id
      LEFT JOIN parkingslot  ps  ON ps.plot_id = pl.lot_id
      GROUP BY pl.lot_id, pl.lot_name, pl.address, lts.total_slot
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/lots", async (req, res) => {
  const { Lot_name, Address, Total_slot } = req.body;
  if (!Lot_name || !Address)
    return res.status(400).json({ error: "Name and address required" });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      "INSERT INTO parkinglot (lot_name, address) VALUES ($1,$2) RETURNING lot_id",
      [Lot_name, Address],
    );
    const lotId = rows[0].lot_id;
    await client.query(
      "INSERT INTO lottotalslot (lot_id, total_slot) VALUES ($1,$2)",
      [lotId, Total_slot || 0],
    );
    await client.query("COMMIT");
    res.status(201).json({ Lot_id: lotId, Lot_name, Address, Total_slot });
  } catch (err) {
    await client.query("ROLLBACK");
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

app.put("/api/lots/:id", async (req, res) => {
  const { Lot_name, Address, Total_slot } = req.body;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      "UPDATE parkinglot SET lot_name=$1, address=$2 WHERE lot_id=$3",
      [Lot_name, Address, req.params.id],
    );
    await client.query(
      "UPDATE lottotalslot SET total_slot=$1 WHERE lot_id=$2",
      [Total_slot, req.params.id],
    );
    await client.query("COMMIT");
    res.json({ message: "Updated" });
  } catch (err) {
    await client.query("ROLLBACK");
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

app.delete("/api/lots/:id", async (req, res) => {
  try {
    await pool.query("DELETE FROM parkinglot WHERE lot_id=$1", [req.params.id]);
    res.json({ message: "Deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// PARKING SLOTS
// ============================================================
app.get("/api/slots", async (req, res) => {
  try {
    let q = `
      SELECT ps.*, pl.lot_name FROM parkingslot ps
      JOIN parkinglot pl ON pl.lot_id = ps.plot_id WHERE 1=1
    `;
    const params = [];
    let idx = 1;
    if (req.query.lot_id) {
      q += ` AND ps.plot_id=$${idx++}`;
      params.push(req.query.lot_id);
    }
    if (req.query.status) {
      q += ` AND ps.statement=$${idx++}`;
      params.push(req.query.status);
    }
    if (req.query.s_type) {
      q += ` AND ps.s_type=$${idx++}`;
      params.push(req.query.s_type);
    }
    q += " ORDER BY ps.slot_id";
    const { rows } = await pool.query(q, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/slots", async (req, res) => {
  const { S_type, PLot_id, Statement } = req.body;
  if (!S_type || !PLot_id)
    return res.status(400).json({ error: "Type and lot required" });
  try {
    const { rows } = await pool.query(
      "INSERT INTO parkingslot (s_type, statement, plot_id) VALUES ($1,$2,$3) RETURNING slot_id",
      [S_type, Statement || "Available", PLot_id],
    );
    res.status(201).json({
      Slot_id: rows[0].slot_id,
      S_type,
      Statement: Statement || "Available",
      PLot_id,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put("/api/slots/:id", async (req, res) => {
  const { Statement } = req.body;
  try {
    await pool.query("UPDATE parkingslot SET statement=$1 WHERE slot_id=$2", [
      Statement,
      req.params.id,
    ]);
    res.json({ message: "Updated" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete("/api/slots/:id", async (req, res) => {
  try {
    await pool.query("DELETE FROM parkingslot WHERE slot_id=$1", [
      req.params.id,
    ]);
    res.json({ message: "Deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// RESERVATIONS  (with transaction + conflict check)
// ============================================================
app.get("/api/reservations", async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT r.*, d.d_name, ps.s_type, ps.plot_id, pl.lot_name
      FROM reservation r
      JOIN driver      d  ON d.did      = r.rd_id
      JOIN parkingslot ps ON ps.slot_id = r.r_slot_id
      JOIN parkinglot  pl ON pl.lot_id  = ps.plot_id
      ORDER BY r.res_id DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/reservations", async (req, res) => {
  const { Start_time, End_time, R_slot_id, RD_id } = req.body;
  if (!Start_time || !End_time || !R_slot_id || !RD_id)
    return res.status(400).json({ error: "All fields required" });
  if (new Date(End_time) <= new Date(Start_time))
    return res.status(400).json({ error: "End time must be after start time" });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Check slot availability
    const { rows: slotRows } = await client.query(
      "SELECT * FROM parkingslot WHERE slot_id=$1 FOR UPDATE",
      [R_slot_id],
    );
    const slot = slotRows[0];
    if (!slot) throw new Error("Slot not found");
    if (slot.statement !== "Available")
      throw new Error(`Slot is currently ${slot.statement}`);

    // Check time conflict
    const { rows: conflicts } = await client.query(
      `
      SELECT res_id FROM reservation
      WHERE r_slot_id=$1 AND r_status IN ('Pending','Confirmed')
        AND NOT (end_time <= $2 OR start_time >= $3)
    `,
      [R_slot_id, Start_time, End_time],
    );
    if (conflicts.length > 0)
      throw new Error("Slot already reserved for this time period");

    const fee = calcFee(slot.s_type, Start_time, End_time);

    const { rows: resRows } = await client.query(
      `INSERT INTO reservation
         (r_status, start_time, end_time, fee, payment_status, r_slot_id, rd_id)
       VALUES ('Confirmed',$1,$2,$3,'Unpaid',$4,$5)
       RETURNING res_id`,
      [Start_time, End_time, fee, R_slot_id, RD_id],
    );

    await client.query(
      "UPDATE parkingslot SET statement='Reserved' WHERE slot_id=$1",
      [R_slot_id],
    );

    await client.query("COMMIT");
    res
      .status(201)
      .json({
        Res_id: resRows[0].res_id,
        fee,
        message: "Reservation confirmed",
      });
  } catch (err) {
    await client.query("ROLLBACK");
    res.status(400).json({ error: err.message });
  } finally {
    client.release();
  }
});

app.put("/api/reservations/:id/status", async (req, res) => {
  const { R_status, Payment_status } = req.body;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      "SELECT * FROM reservation WHERE res_id=$1",
      [req.params.id],
    );
    const reservation = rows[0];
    if (!reservation) throw new Error("Reservation not found");

    await client.query(
      `UPDATE reservation
       SET r_status=$1::reservation_status,
           payment_status = CASE WHEN $2 IS NOT NULL THEN $2::payment_status_enum ELSE payment_status END
       WHERE res_id=$3`,
      [R_status, Payment_status || null, req.params.id],
    );

    if (R_status === "Cancelled" || R_status === "Completed") {
      await client.query(
        "UPDATE parkingslot SET statement='Available' WHERE slot_id=$1",
        [reservation.r_slot_id],
      );
    }
    await client.query("COMMIT");
    res.json({ message: `Status updated to ${R_status}` });
  } catch (err) {
    await client.query("ROLLBACK");
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

app.delete("/api/reservations/:id", async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      "SELECT * FROM reservation WHERE res_id=$1",
      [req.params.id],
    );
    const reservation = rows[0];
    if (
      reservation &&
      ["Pending", "Confirmed"].includes(reservation.r_status)
    ) {
      await client.query(
        "UPDATE parkingslot SET statement='Available' WHERE slot_id=$1",
        [reservation.r_slot_id],
      );
    }
    await client.query("DELETE FROM reservation WHERE res_id=$1", [
      req.params.id,
    ]);
    await client.query("COMMIT");
    res.json({ message: "Deleted" });
  } catch (err) {
    await client.query("ROLLBACK");
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// ============================================================
// ENTRY-EXIT LOGS
// ============================================================
app.get("/api/logs", async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT l.*, v.license_plate, v.v_type, v.model,
             d.d_name, ps.slot_id AS slot_num, pl.lot_name
      FROM entryexitlog l
      JOIN vehicle     v  ON v.v_id     = l.ev_id
      JOIN driver      d  ON d.did      = v.vdid
      JOIN parkingslot ps ON ps.slot_id = l.e_slot_id
      JOIN parkinglot  pl ON pl.lot_id  = ps.plot_id
      ORDER BY l.log_id DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/logs", async (req, res) => {
  const { EV_id, E_slot_id, Entry_time } = req.body;
  if (!EV_id || !E_slot_id)
    return res.status(400).json({ error: "Vehicle and slot required" });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: slotRows } = await client.query(
      "SELECT * FROM parkingslot WHERE slot_id=$1 FOR UPDATE",
      [E_slot_id],
    );
    const slot = slotRows[0];
    if (!slot) throw new Error("Slot not found");
    if (slot.statement === "Occupied")
      throw new Error("Slot is already occupied");

    const { rows } = await client.query(
      "INSERT INTO entryexitlog (entry_time, ev_id, e_slot_id) VALUES ($1,$2,$3) RETURNING log_id",
      [Entry_time || new Date(), EV_id, E_slot_id],
    );
    await client.query(
      "UPDATE parkingslot SET statement='Occupied' WHERE slot_id=$1",
      [E_slot_id],
    );
    await client.query("COMMIT");
    res.status(201).json({ Log_id: rows[0].log_id, message: "Entry logged" });
  } catch (err) {
    await client.query("ROLLBACK");
    res.status(400).json({ error: err.message });
  } finally {
    client.release();
  }
});

// Vehicle Exit — auto-calculate fee
app.put("/api/logs/:id/exit", async (req, res) => {
  const { Exit_time, Payment_status } = req.body;
  const exitAt = Exit_time ? new Date(Exit_time) : new Date();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: logRows } = await client.query(
      `
      SELECT l.*, ps.s_type FROM entryexitlog l
      JOIN parkingslot ps ON ps.slot_id = l.e_slot_id
      WHERE l.log_id=$1
    `,
      [req.params.id],
    );
    const log = logRows[0];
    if (!log) throw new Error("Log not found");
    if (log.exit_time) throw new Error("Vehicle already exited");

    const fee = calcFee(log.s_type, log.entry_time, exitAt);
    await client.query(
      "UPDATE entryexitlog SET exit_time=$1, fee=$2, payment_status=$3 WHERE log_id=$4",
      [exitAt, fee, Payment_status || "Unpaid", req.params.id],
    );
    await client.query(
      "UPDATE parkingslot SET statement='Available' WHERE slot_id=$1",
      [log.e_slot_id],
    );
    await client.query("COMMIT");
    res.json({ fee, message: "Exit recorded" });
  } catch (err) {
    await client.query("ROLLBACK");
    res.status(400).json({ error: err.message });
  } finally {
    client.release();
  }
});

app.delete("/api/logs/:id", async (req, res) => {
  try {
    await pool.query("DELETE FROM entryexitlog WHERE log_id=$1", [
      req.params.id,
    ]);
    res.json({ message: "Deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// USER PORTAL APIs
// ============================================================

// Login by phone number
app.post("/api/user/login", async (req, res) => {
  const { phone } = req.body;
  if (!phone) return res.status(400).json({ error: "Phone required" });
  try {
    const { rows } = await pool.query("SELECT * FROM driver WHERE phone=$1", [
      phone,
    ]);
    if (!rows[0])
      return res
        .status(404)
        .json({ error: "No account found with this phone number" });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Register new driver (user self-registration)
app.post("/api/user/register", async (req, res) => {
  const { D_name, Phone, Email } = req.body;
  if (!D_name || !Phone || !Email)
    return res.status(400).json({ error: "All fields required" });
  try {
    const { rows } = await pool.query(
      "INSERT INTO driver (d_name, phone, email) VALUES ($1,$2,$3) RETURNING did",
      [D_name, Phone, Email],
    );
    res.status(201).json({ Did: rows[0].did, D_name, Phone, Email });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get available lots with slot counts
app.get("/api/user/lots", async (req, res) => {
  try {
    const { rows: lots } = await pool.query(`
      SELECT pl.lot_id, pl.lot_name, pl.address, lts.total_slot,
        SUM(CASE WHEN ps.statement='Available' THEN 1 ELSE 0 END) AS available_count,
        SUM(CASE WHEN ps.statement='Occupied'  THEN 1 ELSE 0 END) AS occupied_count,
        SUM(CASE WHEN ps.statement='Reserved'  THEN 1 ELSE 0 END) AS reserved_count
      FROM parkinglot pl
      LEFT JOIN lottotalslot lts ON lts.lot_id = pl.lot_id
      LEFT JOIN parkingslot  ps  ON ps.plot_id  = pl.lot_id
      GROUP BY pl.lot_id, pl.lot_name, pl.address, lts.total_slot
    `);
    res.json(lots);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get available slots for a lot (optionally filter by vehicle type)
app.get("/api/user/lots/:lotId/slots", async (req, res) => {
  try {
    let q = `SELECT * FROM parkingslot WHERE plot_id=$1 AND statement='Available'`;
    const params = [req.params.lotId];
    if (req.query.v_type) {
      q += " AND s_type=$2";
      params.push(req.query.v_type);
    }
    const { rows } = await pool.query(q, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get driver's own reservations
app.get("/api/user/:driverId/reservations", async (req, res) => {
  try {
    const { rows } = await pool.query(
      `
      SELECT r.*, ps.s_type, pl.lot_name, pl.address
      FROM reservation r
      JOIN parkingslot ps ON ps.slot_id = r.r_slot_id
      JOIN parkinglot  pl ON pl.lot_id  = ps.plot_id
      WHERE r.rd_id = $1
      ORDER BY r.res_id DESC
    `,
      [req.params.driverId],
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get driver's own vehicles
app.get("/api/user/:driverId/vehicles", async (req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT * FROM vehicle WHERE vdid=$1 ORDER BY v_id",
      [req.params.driverId],
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Add vehicle for a driver
app.post("/api/user/:driverId/vehicles", async (req, res) => {
  const { License_Plate, V_type, Model } = req.body;
  if (!License_Plate || !V_type || !Model)
    return res.status(400).json({ error: "All fields required" });
  try {
    const { rows } = await pool.query(
      "INSERT INTO vehicle (license_plate, v_type, model, vdid) VALUES ($1,$2,$3,$4) RETURNING v_id",
      [License_Plate, V_type, Model, req.params.driverId],
    );
    res.status(201).json({ V_id: rows[0].v_id, License_Plate, V_type, Model });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get driver's entry-exit logs (via vehicles)
app.get("/api/user/:driverId/logs", async (req, res) => {
  try {
    const { rows } = await pool.query(
      `
      SELECT l.*, v.license_plate, v.v_type, v.model, ps.slot_id, pl.lot_name
      FROM entryexitlog l
      JOIN vehicle     v  ON v.v_id     = l.ev_id
      JOIN parkingslot ps ON ps.slot_id = l.e_slot_id
      JOIN parkinglot  pl ON pl.lot_id  = ps.plot_id
      WHERE v.vdid = $1
      ORDER BY l.log_id DESC
    `,
      [req.params.driverId],
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Cancel own reservation
app.put("/api/user/reservations/:id/cancel", async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      "SELECT * FROM reservation WHERE res_id=$1",
      [req.params.id],
    );
    const reservation = rows[0];
    if (!reservation) throw new Error("Reservation not found");
    if (!["Pending", "Confirmed"].includes(reservation.r_status))
      throw new Error("Cannot cancel this reservation");
    await client.query(
      "UPDATE reservation SET r_status='Cancelled' WHERE res_id=$1",
      [req.params.id],
    );
    await client.query(
      "UPDATE parkingslot SET statement='Available' WHERE slot_id=$1",
      [reservation.r_slot_id],
    );
    await client.query("COMMIT");
    res.json({ message: "Reservation cancelled" });
  } catch (err) {
    await client.query("ROLLBACK");
    res.status(400).json({ error: err.message });
  } finally {
    client.release();
  }
});

// ============================================================
// SERVE FRONTEND
// ============================================================
app.get("/admin", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "admin.html"));
});
app.get("/user", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "user.html"));
});
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// ============================================================
// START SERVER
// ============================================================
const PORT = process.env.PORT || 3000;
app.listen(PORT, async () => {
  try {
    await pool.query("SELECT 1");
    console.log(
      `✅ Supabase/PostgreSQL connected to '${process.env.DB_NAME || "smart_parking"}'`,
    );
  } catch (e) {
    console.error("❌ Supabase connection failed:", e.message);
    console.error("   Check your DATABASE_URL in .env");
  }
  console.log(`🚀 SmartPark server running at http://localhost:${PORT}`);
});
