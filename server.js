
// 1. Initialise Express
const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const cors = require("cors");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 5000;

// 2. All our app is going to use JSON
app.use(express.json());
app.use(cors());

// 3. Connect to MongoDB
mongoose.connect("mongodb+srv://kusettyniharika_db_user:BDOeZ4vvNkrm3Nj4@cluster0.bveawzb.mongodb.net/server")
.then(() => {
    console.log("MongoDB connected successfully!");

    // Start server after MongoDB connection
    app.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
    });
})
.catch(err => console.log("MongoDB connection error:", err.message));

// 4. Create User Schema
const userSchema = new mongoose.Schema({
    name: String,
    email: {
        type: String,
        unique: true,
        lowercase: true,
        trim: true
    },
    password: String
});

// 5. Create User Model
const User = mongoose.model("User", userSchema);

// 6. Create Medicine Schema
const medicineSchema = new mongoose.Schema({
    medicineName: String,
    dosage: String,
    date: Date,
    time: String,
    notes: String,
    status: {
        type: String,
        enum: ["Pending", "Taken"],
        default: "Pending"
    },
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
    }
});

// 7. Create Medicine Model
const Medicine = mongoose.model("Medicine", medicineSchema);

// 8. Authentication Middleware
function verifyToken(req, res, next) {
    try {
        const token = req.headers.authorization.split(" ")[1];

        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        req.userId = decoded.userId;
        next();

    } catch (error) {
        res.status(401).json({
            error: "Please login first"
        });
    }
}

// 9. Health Check
app.get("/", (req, res) => {
    res.send("Medicine Reminder Application is running successfully with MongoDB.");
});

// 10. Register User - POST
app.post("/register", async (req, res) => {
    try {
        const { name, email, password } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({
                error: "All fields are required"
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                error: "Password must contain at least 8 characters"
            });
        }

        const existingUser = await User.findOne({
            email: email.trim().toLowerCase()
        });

        if (existingUser) {
            return res.status(409).json({
                error: "Email already registered"
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const user = new User({
            name,
            email: email.trim().toLowerCase(),
            password: hashedPassword
        });

        await user.save();

        res.status(201).json({
            message: "User registered successfully"
        });

    } catch (error) {
        res.status(500).json({
            error: error.message
        });
    }
});

// 11. Login User - POST
app.post("/api/auth/login", async (req, res) => {
    try {
        const { email, password } = req.body;

        const user = await User.findOne({
            email: email.trim().toLowerCase()
        });

        if (!user) {
            return res.status(401).json({
                error: "Invalid email or password"
            });
        }

        const isMatch = await bcrypt.compare(
            password,
            user.password
        );

        if (!isMatch) {
            return res.status(401).json({
                error: "Invalid email or password"
            });
        }

        const token = jwt.sign(
            { userId: user._id },
            process.env.JWT_SECRET,
            { expiresIn: "1d" }
        );

        res.json({
            message: "Login successful",
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email
            }
        });

    } catch (error) {
        res.status(500).json({
            error: error.message
        });
    }
});

// 12. Add Medicine - POST
app.post("/api/medicines", verifyToken, async (req, res) => {
    try {
        const { medicineName, dosage, date, time, notes } = req.body;

        if (!medicineName || !dosage || !date || !time) {
            return res.status(400).json({
                error: "Medicine name, dosage, date and time are required"
            });
        }

        const medicine = new Medicine({
            medicineName,
            dosage,
            date,
            time,
            notes,
            user: req.userId
        });

        const result = await medicine.save();

        res.status(201).json({
            message: "Medicine added successfully",
            medicine: result
        });

    } catch (error) {
        res.status(500).json({
            error: error.message
        });
    }
});

// 13. Fetch All Medicines - GET
app.get("/api/medicines", verifyToken, async (req, res) => {
    try {
        const output = await Medicine.find({
            user: req.userId
        });

        res.json(output);

    } catch (error) {
        res.status(500).json({
            error: error.message
        });
    }
});

// 14. Fetch Medicine by ID - GET
app.get("/api/medicines/:id", verifyToken, async (req, res) => {
    try {
        const medicine = await Medicine.findOne({
            _id: req.params.id,
            user: req.userId
        });

        if (!medicine) {
            return res.status(404).json({
                error: "Medicine not found"
            });
        }

        res.json(medicine);

    } catch (error) {
        res.status(400).json({
            error: error.message
        });
    }
});
// Update Medicine - PUT
app.put("/api/medicines/:id", verifyToken, async (req, res) => {
    try {
        const { medicineName, dosage, date, time, notes } = req.body;

        if (!medicineName || !dosage || !date || !time) {
            return res.status(400).json({
                error: "All required fields must be provided"
            });
        }

        const result = await Medicine.findOneAndUpdate(
            {
                _id: req.params.id,
                user: req.userId
            },
            {
                medicineName,
                dosage,
                date,
                time,
                notes
            },
            {
               returnDocument: "after",
    runValidators: true
            }
        );

        if (!result) {
            return res.status(404).json({
                error: "Medicine not found"
            });
        }

        res.status(200).json({
            message: "Medicine updated successfully",
            medicine: result
        });

    } catch (error) {
        res.status(500).json({
            error: error.message
        });
    }
});

// 15. Delete Medicine by ID - DELETE
app.delete("/api/medicines/:id", verifyToken, async (req, res) => {
    try {
        const result = await Medicine.findOneAndDelete({
            _id: req.params.id,
            user: req.userId
        });

        if (!result) {
            return res.status(404).json({
                error: "Medicine not found"
            });
        }

        res.json({
            message: "Medicine deleted successfully"
        });

    } catch (error) {
        res.status(500).json({
            error: error.message
        });
    }
});

// 16. Mark Medicine as Taken - PATCH
app.patch("/api/medicines/:id/taken", verifyToken, async (req, res) => {
    try {
        const result = await Medicine.findOneAndUpdate(
            {
                _id: req.params.id,
                user: req.userId
            },
            {
                status: "Taken"
            },
            {
                
    returnDocument: "after"

            }
        );

        if (!result) {
            return res.status(404).json({
                error: "Medicine not found"
            });
        }

        res.json({
            message: "Medicine marked as Taken",
            medicine: result
        });

    } catch (error) {
        res.status(500).json({
            error: error.message
        });
    }
});
