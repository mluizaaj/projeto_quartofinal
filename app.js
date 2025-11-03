import express from "express";
const session = require('express-session');
const flash = require('connect-flash');
const path = require('path');
import { PrismaClient } from "./generated/prisma";

const prisma = new PrismaClient();

const app = express();
const pool = 3000 ({
  user: 'postgres',
  host: 'localhost',
  database: 'bancosuper',
  password: '123',
  port: 5432,
});

// Configurações
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.use(session({
  secret: 'segredo-super',
  resave: false,
  saveUninitialized: true,
}));

app.use(flash());

// Middleware para proteger rotas
function checkAuth(req, res, next) {
  if (req.session.user) next();
  else res.redirect('/login');
}

// Middleware para permitir só admin
function checkAdmin(req, res, next) {
  if (req.session.user && req.session.user.role === 'admin') next();
  else res.status(403).send('Acesso negado');
}

// Middleware para permitir só funcionário
function checkFuncionario(req, res, next) {
  if (req.session.user && req.session.user.role === 'funcionario') next();
  else res.status(403).send('Acesso negado');
}

// Rota login - GET
app.get('/login', (req, res) => {
  res.render('login', { message: req.flash('error') });
});

// Rota login - POST
app.post('/login', async (req, res) => {
  const { login, senha } = req.body;

  if (login === 'nathan@gmail.com' && senha === '123') {
    req.session.user = { email: login, role: 'admin' };
    return res.redirect('/estudo');
  }

  try {
    const result = await pool.query('SELECT * FROM funcionario WHERE emailf = $1', [login]);
    if (result.rowCount === 1) {
      const user = result.rows[0];
      if (senha === user.senha) {  // Senha em texto simples (para produção use bcrypt)
        req.session.user = { id: user.idf, email: user.emailf, role: 'funcionario' };
        return res.redirect('/telafunc');
      }
    }
    req.flash('error', 'Email ou senha inválidos!');
    res.redirect('/login');
  } catch (error) {
    console.error(error);
    res.send('Erro no servidor');
  }
});

// Logout
app.get('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/login');
  });
});

// Página para Admin
app.get('/estudo', checkAdmin, (req, res) => {
  res.render('estudo', { user: req.session.user });
});

// Tela funcionário - listagem produtos
app.get('/telafunc', checkFuncionario, async (req, res) => {
  try {
    const produtos = await pool.query('SELECT * FROM produtos WHERE id_funcionario = $1', [req.session.user.id]);
    res.render('telafunc', { user: req.session.user, produtos: produtos.rows, mensagem: req.flash('info') });
  } catch (error) {
    res.send('Erro ao carregar produtos');
  }
});

// Adicionar/editar produto
app.post('/produto/save', checkFuncionario, async (req, res) => {
  const { idp, nomep, quantidade_estoque, preco } = req.body;
  const idFuncionario = req.session.user.id;

  try {
    if (idp) {
      await pool.query(
        'UPDATE produtos SET nomep=$1, quantidade_estoque=$2, preco=$3 WHERE idp=$4 AND id_funcionario=$5',
        [nomep, quantidade_estoque, preco, idp, idFuncionario]
      );
      req.flash('info', 'Produto atualizado com sucesso!');
    } else {
      await pool.query(
        'INSERT INTO produtos (nomep, quantidade_estoque, preco, id_funcionario) VALUES ($1, $2, $3, $4)',
        [nomep, quantidade_estoque, preco, idFuncionario]
      );
      req.flash('info', 'Produto cadastrado com sucesso!');
    }
    res.redirect('/telafunc');
  } catch (error) {
    req.flash('info', 'Erro ao salvar produto');
    res.redirect('/telafunc');
  }
});

// Excluir produto
app.get('/produto/delete/:idp', checkFuncionario, async (req, res) => {
  const idp = req.params.idp;
  const idFuncionario = req.session.user.id;

  try {
    const result = await pool.query('DELETE FROM produtos WHERE idp=$1 AND id_funcionario=$2', [idp, idFuncionario]);
    if (result.rowCount > 0) {
      req.flash('info', 'Produto excluído com sucesso!');
    } else {
      req.flash('info', 'Você não tem permissão para excluir este produto.');
    }
    res.redirect('/telafunc');
  } catch (error) {
    req.flash('info', 'Erro ao excluir produto');
    res.redirect('/telafunc');
  }
});

// Página da planta (estática)
app.get('/planta', checkAuth, (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'planta.html'));
});

// Redireciona root para login
app.get('/', (req, res) => {
  res.redirect('/login');
});

const PORT = 3000;
app.listen(PORT, () => {
  console.log(`Servidor rodando na porta ${PORT}`);
});