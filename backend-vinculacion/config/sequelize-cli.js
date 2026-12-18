const dotenv = require('dotenv');

// Mantener la misma precedencia que config/database.js: la cadena inyectada
// por Aspire tiene prioridad sobre los valores locales del archivo .env.
dotenv.config({ override: true });

const defaults = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || 'finca_lodana',
  username: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || '',
};

const connectionEntry = Object.entries(process.env).find(([key]) =>
  key.toLowerCase().startsWith('connectionstrings__') || key.toLowerCase() === 'connectionstring',
);

if (connectionEntry) {
  const value = connectionEntry[1];
  if (/^postgres(?:ql)?:\/\//i.test(value)) {
    const uri = new URL(value);
    defaults.host = uri.hostname || defaults.host;
    defaults.port = Number(uri.port || defaults.port);
    defaults.database = decodeURIComponent(uri.pathname.replace(/^\//, '')) || defaults.database;
    defaults.username = decodeURIComponent(uri.username || defaults.username);
    defaults.password = decodeURIComponent(uri.password || defaults.password);
  } else {
    const params = {};
    value.split(';').forEach((part) => {
      const separator = part.indexOf('=');
      if (separator < 0) return;
      params[part.slice(0, separator).trim().toLowerCase()] = part.slice(separator + 1).trim();
    });
    defaults.host = params.host || params.server || defaults.host;
    defaults.port = Number(params.port || defaults.port);
    defaults.database = params.database || params.db || defaults.database;
    defaults.username = params.username || params.user || params['user id'] || defaults.username;
    defaults.password = params.password || params.pwd || defaults.password;
  }
}

const databaseConfig = { ...defaults, dialect: 'postgres' };

module.exports = {
  development: databaseConfig,
  test: databaseConfig,
  production: databaseConfig,
};
