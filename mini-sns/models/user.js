const mongoose = require("mongoose");
const bcrypt = require("bcrypt"); //para encriptar

const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true }, // username unico
  password: { type: String, required: true },
  name: { type: String, required: true },
  friends: [{ type: String }],
});

//middleware que revisa datos antes d eguardarse
userSchema.pre("save", async function () {
  if (this.isModified("password")) {
    this.password = await bcrypt.hash(this.password, 10);
  }
});

module.exports = mongoose.model("User", userSchema);
