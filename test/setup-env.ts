// Variables mínimas para que la app arranque en los tests e2e.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
process.env.FRONTEND_URL = 'http://localhost:5173';
process.env.JWT_ACCESS_SECRET = 'secreto-de-pruebas-con-mas-de-32-caracteres';
process.env.DISABLE_RATE_LIMIT = 'true';
