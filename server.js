const express = require("express");
const mysql = require("mysql2");
const cors = require("cors");
const bodyParser = require("body-parser");
const fetch = require("node-fetch");

const app = express();
app.use(cors());
app.use(bodyParser.json());

const db = mysql.createConnection({
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASS || "",
  database: process.env.DB_NAME || "pixel_store"
});

db.connect(err => {
  if (err) {
    console.error("Erro banco:", err);
    return;
  }
  console.log("🟢 Banco conectado");
});

app.post("/api/pedido", async (req, res) => {
  try {
    const { cliente, carrinho } = req.body;

    const total = carrinho.reduce((s, p) => s + p.preco, 0);
    const frete = total > 150 ? 0 : 35;
    const final = total + frete;

    const [clienteResult] = await db.promise().query(
      "INSERT INTO clientes SET ?",
      cliente
    );

    const clienteId = clienteResult.insertId;

    const [pedidoResult] = await db.promise().query(
      "INSERT INTO pedidos SET ?",
      {
        cliente_id: clienteId,
        total,
        frete,
        status: "pendente"
      }
    );

    const pedidoId = pedidoResult.insertId;

    for (let item of carrinho) {
      await db.promise().query(
        "INSERT INTO pedido_itens SET ?",
        {
          pedido_id: pedidoId,
          produto_id: item.id || 0,
          nome: item.nome,
          preco: item.preco
        }
      );
    }

    const pixRes = await fetch("https://access-token-xofz.onrender.com/create-pix", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: final })
    });

    const pixData = await pixRes.json();

    res.json({
      pedidoId,
      total: final,
      qr_code: pixData.qr_code_base64,
      copia_cola: pixData.qr_code
    });

  } catch (err) {
    console.error("Erro:", err);
    res.status(500).json({ erro: "Erro no servidor" });
  }
});

app.get("/api/pedidos", (req, res) => {
  db.query("SELECT * FROM pedidos ORDER BY id DESC", (err, result) => {
    if (err) return res.status(500).json(err);
    res.json(result);
  });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`🚀 Rodando na porta ${PORT}`);
});
