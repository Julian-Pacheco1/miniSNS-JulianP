const chalk = require("chalk");
const express = require("express");
const app = express();
const path = require("path");
const morgan = require("morgan");
const cookieParser = require("cookie-parser");
const session = require("express-session");
const bcrypt = require("bcrypt");
//ejs no es exporta como estas

const Feed = require("./models/feed");
const User = require("./models/user");

//asi se usa, en express se llama viwe
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views")); //hay que asignarle un directorio

app.use("/css", express.static(path.join(__dirname, "public", "css")));
app.use("/js", express.static(path.join(__dirname, "public", "js")));
app.use(morgan("common")); // morgan tiene muchos usos, aki usamos common
app.use(cookieParser()); //todos los cookies pasan por aqui
//opcion de uso, esto es para cifrar

app.use(
  session({
    secret: "mySecretKey",
    resave: false,
    saveUninitialized: false,
    cookie: {
      maxAge: 1000 * 60 * 5,
    }, //
  })
);

app.use(express.urlencoded({ extended: true }));

const mongoose = require("mongoose"); // Connect to MongoDB (only once when the server starts)
mongoose
  .connect("mongodb://localhost:27017/my_first_db")
  .then(() =>
    console.log(chalk.bgHex("#b2ebf2").black.bold(" 🌤️ MongoDB Connected 🌤️ "))
  )
  .catch(console.error);

// app.get("/test", (req, res) => {
//   res.render("test", { name: "juan", apellido: "pepe" }); // este name lo imprimo en el html con <%=  %>
// });

//req post, envio info
//body recibe la info de username y passowrd
app.post("/login", async (req, res) => {
  const { username, password } = req.body;
  try {
    const user = await User.findOne({ username }); //busca un username igual
    if (!user || !(await bcrypt.compare(password, user.password))) {
      // si alguno de los dos no concuerda
      return res.send("Invalid username or password!");
    }
    req.session.username = user.username;
    res.redirect("/posts");
  } catch (err) {
    console.error("Error during login:", err);
    res.status(500).send("Error during login");
  }
});

app.get("/logout", (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.send("Error logging out");
    }
    res.clearCookie("connect.sid");
    res.redirect("/");
  });
});

// app.get("/set", (req, res) => {
//   //tiempo en sesion
//   res.cookie("username", "Diego", { maxAge: 60000 }); //crear nuevo cookie y enviarlo, 6k,  seg
//   res.cookie("inspeccionar", "appcookie", { maxAge: 60000 }); //las cookies duran 1 min ahiÑ
//   res.send("cookie set");
// });

app.get("/", (req, res) => {
  //res.sendFile(path.join(__dirname, "public", "index.html"));
  res.render("index", { username: req.session.username }); //para que sepa la data
});

app.get("/posts", async (req, res) => {
  console.log(req.session.username);

  if (!req.session.username) {
    res.redirect("/");
  }

  try {
    const posts = await Feed.find({ author: req.session.username }).sort({
      createdAt: -1,
    });

    res.render("posts", { posts });
  } catch (error) {
    console.error("Error loading posts", err);
    res.status(500).send("Error loading posts");
  }
});

// app.get("/get", (req, res) => {
//   console.log(req.cookies);
// });

app.get("/write", (req, res) => {
  console.log(req.session.username);
  if (req.session.username) {
    // res.sendFile(path.join(__dirname, "public", "write.html"));
    res.render("write");
  } else {
    res.redirect("/");
  }
});

app.post("/write", async (req, res) => {
  const { content } = req.body;
  if (!req.session.username) {
    return res.redirect("/");
  }
  const newFeed = new Feed({
    content,
    author: req.session.username,
  });
  // Save the new feed to the database
  // and redirect to the posts page
  await newFeed
    .save()
    .then(() => {
      console.log("Feed saved successfully");
      res.redirect("/posts");
    })
    .catch((err) => {
      console.error("Error saving feed:", err);
      res.status(500).send("Error saving feed");
    });
});

app.get("/register", (req, res) => {
  res.render("register");
});

app.post("/register", async (req, res) => {
  const { username, password, name } = req.body;
  //console.log({ username, password, name });
  try {
    const existingUser = await User.findOne({ username });
    if (existingUser) {
      return res.send("Username already exists!");
    }
    const newUser = new User({ username, password, name });
    await newUser.save();
    res.redirect("/");
  } catch (err) {
    console.error("Error during registration:", err);
    res.status(500).send("Error during registration");
  }
});

app.get("/friends/list", async (req, res) => {
  if (!req.session.username) {
    return res.redirect("/");
  }
  try {
    const user = await User.findOne({ username: req.session.username }); //los amigos relacionados a mi cuewnta
    res.render("friends", { friends: user.friends, findedfriends: [] });
  } catch (err) {
    console.error("Error fetching friends list:", err);
    res.status(500).send("Error fetching friends list");
  }
});

app.post("/friends/search", async (req, res) => {
  const { friendUsername } = req.body;
  if (!req.session.username) {
    return res.redirect("/");
  }
  try {
    // Search for the logged-in user
    const user = await User.findOne({ username: req.session.username });
    // Search for users whose username includes the search term
    const findedfriends = await User.find({
      $and: [
        // includes search term
        { username: { $regex: friendUsername, $options: "i" } },
        // exclude already added friends and self
        { username: { $nin: [...user.friends, user.username] } },
      ],
    });
    res.render("friends", { friends: user.friends, findedfriends });
  } catch (err) {
    console.error("Error searching for friends:", err);
    res.status(500).send("Error searching for friends");
  }
});

app.post("/friends/add", async (req, res) => {
  const { friendUsername } = req.body;
  if (!req.session.username) {
    return res.redirect("/");
  }
  try {
    const user = await User.findOne({ username: req.session.username });
    const friend = await User.findOne({ username: friendUsername });
    if (!friend) {
      return res.send("User not found!");
    }
    if (user.friends.includes(friend.username)) {
      return res.send("Already friends!");
    }
    user.friends.push(friend.username);
    await user.save();
    res.redirect("/friends/list");
  } catch (err) {
    console.error("Error adding friend:", err);
    res.status(500).send("Error adding friend");
  }
});

// const sampleFeed = new Feed({
//   content: "This is my first SNS feed!",
//   author: "TEST_USER",
// });
// sampleFeed
//   .save()
//   .then(() => console.log(" Test fed saved"))
//   .catch((err) => console.error(" Error:", err));

app.listen(3000, () => {
  console.log(chalk.bgHex("#ff69b4").white.bold(" EXPRESS SERVERSTARTED "));
  console.log(
    chalk.green("Running at: ") + chalk.cyan("http://localhost:3000")
  );
});
