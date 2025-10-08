import express from "express";
import bodyParser from "body-parser";
import pg from "pg";
import axios from "axios";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const port = 3000;

app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static("public"));

let covers = {};

const db = new pg.Client({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASS,
  port: 5432,
});
db.connect();

async function getBooks() {
  const result = await db.query("SELECT * FROM books");
  return result.rows;
}

async function getBookCover(isbn) {
  if (covers[isbn]) {
    console.log("Cache hit");
    return covers[isbn];
  }

  const url = `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg`;
  const response = await axios.get(url, { responseType: "arraybuffer" });

  const base64Image = Buffer.from(response.data, "binary").toString("base64");
  const mimeType = response.headers["content-type"];

  const cover = `data:${mimeType};base64,${base64Image}`;
  covers[isbn] = cover;

  return cover;
}

app.get("/", async (req, res) => {
  const books = await getBooks();
  const booksWithCovers = await Promise.all(
    books.map(async (book) => ({
      ...book,
      cover: await getBookCover(book.isbn),
    }))
  );
  res.render("index.ejs", {
    books: booksWithCovers,
  });
});

app.get("/new", async (req, res) => {
  res.render("new.ejs");
});

app.post("/new", async (req, res) => {
  const title = req.body.title;
  const author = req.body.author;
  const date = req.body.date;
  const isbn = req.body.isbn;
  const rating = parseFloat(req.body.rating);
  const notes = req.body.notes;
  await db.query(
    "INSERT INTO books (title, rating, notes, isbn, author, date_read) VALUES ($1, $2, $3, $4, $5, $6)",
    [title, rating, notes, isbn, author, date]
  );
  res.redirect("/");
});

app.get("/edit/:id", async (req, res) => {
  const id = req.params.id;
  const result = await db.query("SELECT * FROM books WHERE id = $1", [id]);
  const book = {
    ...result.rows[0],
    cover: await getBookCover(result.rows[0].isbn),
  };
  res.render("edit.ejs", {
    id: book.id,
    title: book.title,
    rating: book.rating,
    author: book.author,
    notes: book.notes,
    cover: book.cover,
  });
});

app.post("/edit/:id", async (req, res) => {
  const id = req.params.id;
  const rating = req.body.rating;
  const notes = req.body.notes;
  await db.query("UPDATE books SET rating = $1, notes = $2 WHERE id = $3", [
    rating,
    notes,
    id,
  ]);
  res.redirect("/");
});

app.post("/delete/:id", async (req, res) => {
  const id = req.params.id;
  await db.query("DELETE FROM books WHERE id = $1", [id]);
  res.redirect("/");
});

app.listen(port, () => {
  console.log(`Application listening on port ${port}`);
});
