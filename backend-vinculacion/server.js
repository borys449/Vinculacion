<<<<<<< HEAD
require('./otel');

const express = require('express');
const dotenv = require('dotenv');
const cors = require('cors');
const os = require('node:os');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const cookieParser = require('cookie-parser'); 
const { connectDB } = require('./config/database');
const { assertJwtSecretConfigured } = require('./config/jwt');

const morgan = require('morgan');
const { errorHandler } = require('./middleware/errorMiddleware');

// Cargar variables de entorno
dotenv.config({ override: true });

// Inicializar la aplicación Express
const app = express(); 

// Configuración de middlewares globales
app.use(cookieParser()); 
app.use(helmet());

// Logging en desarrollo
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

const frontendPort = process.env.FRONTEND_PORT || '3001';
const localNetworkOrigins = Object.values(os.networkInterfaces())
  .flatMap((interfaces) => interfaces || [])
  .filter((networkInterface) => networkInterface.family === 'IPv4' && !networkInterface.internal)
  .map((networkInterface) => `http://${networkInterface.address}:${frontendPort}`);
const configuredFrontendOrigins = (process.env.FRONTEND_URL || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
const allowedFrontendOrigins = new Set([
  `http://localhost:${frontendPort}`,
  `http://127.0.0.1:${frontendPort}`,
  ...localNetworkOrigins,
  ...configuredFrontendOrigins,
]);

// Configuración de CORS para los orígenes locales y de red del frontend
const corsOptions = {
  origin: (origin, callback) => {
    callback(null, !origin || allowedFrontendOrigins.has(origin));
  },
  credentials: true,
  optionsSuccessStatus: 200,
};
app.use(cors(corsOptions));

// Rate Limiting - Limitar peticiones por IP
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: process.env.NODE_ENV === 'development' ? 10000 : 100,
  message: 'Demasiadas peticiones desde esta IP, por favor intente más tarde',
});
app.use('/api/', limiter);

// Rate Limiting específico para login (más restrictivo)
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: process.env.NODE_ENV === 'development' ? 10000 : 20,
  message: 'Demasiados intentos de login, por favor intente más tarde',
});
app.use('/api/auth/login', loginLimiter);

// Middleware para parsear JSON con límite de tamaño
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Cargar modelos para establecer relaciones
const db = require('./models');

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/usuarios', require('./routes/usuarios'));
app.use('/api/cultivos', require('./routes/cultivos'));
app.use('/api/ganado', require('./routes/ganado'));
app.use('/api/registros', require('./routes/registros'));
app.use('/api/contabilidad', require('./routes/contabilidad'));
app.use('/api/inventario', require('./routes/inventario'));
app.use('/api/fincas', require('./routes/fincas'));
app.use('/api/lotes', require('./routes/lotes'));

// Ruta de prueba
app.get('/', (req, res) => {
  res.json({
    message: 'API Finca LODANA - Sistema de Gestión Agropecuaria',
    version: '2.0.0',
    database: 'PostgreSQL',
  });
});

// Manejo de errores
app.use(errorHandler);

const PORT = process.env.PORT || 3000;

// Levantar el servidor solo si no estamos en entorno de pruebas y si es el archivo principal
if (process.env.NODE_ENV !== 'test') {
  if (require.main === module) {
    assertJwtSecretConfigured();
    void connectDB().catch((error) => {
      console.error('Error al conectar con la base de datos:', error);
    });

    app.listen(PORT, async () => {
      console.log(`Servidor corriendo en puerto ${PORT}`);
      console.log(`Entorno: ${process.env.NODE_ENV || 'development'}`);

      // 🚀 VERIFICACIÓN E INYECCIÓN AUTOMÁTICA DE LA COLUMNA "estado"
      try {
        const sequelizeInstance = db.sequelize;
        if (sequelizeInstance) {
          const queryInterface = sequelizeInstance.getQueryInterface();
          
          const tableDefinition = await queryInterface.describeTable('ganado');
          
          if (!tableDefinition.estado) {
            await queryInterface.addColumn('ganado', 'estado', {
              type: sequelizeInstance.Sequelize.STRING(50),
              allowNull: false,
              defaultValue: 'activo'
            });
            console.log('--- Migración automática exitosa: Columna "estado" añadida a la tabla ganado ---');
          }
        }
      } catch (error) {
        console.log('\n======================================================');
        console.log('Aviso de BD Local: No se pudo verificar la columna "estado".');
        console.log('Razón:', error.message);
        console.log('======================================================\n');
      }

      // 🚀 INICIALIZACIÓN DE FINCA BASE LODANA, PERÍMETRO Y VINCULACIÓN MULTI-TENANCY
      try {
        const { initFincaBase } = require('./scripts/initFincaBase');
        await initFincaBase();
      } catch (seedError) {
        console.log('Aviso: No se pudo inicializar la finca base:', seedError.message);
      }
    });
  }
} 

module.exports = app;
=======
require('./otel');

const express = require('express');
const dotenv = require('dotenv');
const cors = require('cors');
const os = require('node:os');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const cookieParser = require('cookie-parser'); 
const { connectDB } = require('./config/database');
const { assertJwtSecretConfigured } = require('./config/jwt');

const morgan = require('morgan');
const { errorHandler } = require('./middleware/errorMiddleware');

// Cargar variables de entorno
dotenv.config({ override: true });

// Inicializar la aplicación Express
const app = express(); 

// Configuración de middlewares globales
app.use(cookieParser()); 
app.use(helmet());

// Logging en desarrollo
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

const frontendPort = process.env.FRONTEND_PORT || '3001';
const localNetworkOrigins = Object.values(os.networkInterfaces())
  .flatMap((interfaces) => interfaces || [])
  .filter((networkInterface) => networkInterface.family === 'IPv4' && !networkInterface.internal)
  .map((networkInterface) => `http://${networkInterface.address}:${frontendPort}`);
const configuredFrontendOrigins = (process.env.FRONTEND_URL || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
const allowedFrontendOrigins = new Set([
  `http://localhost:${frontendPort}`,
  `http://127.0.0.1:${frontendPort}`,
  ...localNetworkOrigins,
  ...configuredFrontendOrigins,
]);

// Configuración de CORS para los orígenes locales y de red del frontend
const corsOptions = {
  origin: (origin, callback) => {
    callback(null, !origin || allowedFrontendOrigins.has(origin));
  },
  credentials: true,
  optionsSuccessStatus: 200,
};
app.use(cors(corsOptions));

// Rate Limiting - Limitar peticiones por IP
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: process.env.NODE_ENV === 'development' ? 10000 : 100,
  message: 'Demasiadas peticiones desde esta IP, por favor intente más tarde',
});
app.use('/api/', limiter);

// Rate Limiting específico para login (más restrictivo)
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: process.env.NODE_ENV === 'development' ? 10000 : 20,
  message: 'Demasiados intentos de login, por favor intente más tarde',
});
app.use('/api/auth/login', loginLimiter);

// Middleware para parsear JSON con límite de tamaño
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Cargar modelos para establecer relaciones
const db = require('./models');

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/usuarios', require('./routes/usuarios'));
app.use('/api/cultivos', require('./routes/cultivos'));
app.use('/api/ganado', require('./routes/ganado'));
app.use('/api/registros', require('./routes/registros'));
app.use('/api/fincas', require('./routes/fincas'));
app.use('/api/lotes', require('./routes/lotes'));

// Ruta de prueba
app.get('/', (req, res) => {
  res.json({
    message: 'API Finca LODANA - Sistema de Gestión Agropecuaria',
    version: '2.0.0',
    database: 'PostgreSQL',
  });
});

// Manejo de errores
app.use(errorHandler);

const PORT = process.env.PORT || 3000;

// Levantar el servidor solo si no estamos en entorno de pruebas y si es el archivo principal
if (process.env.NODE_ENV !== 'test') {
  if (require.main === module) {
    assertJwtSecretConfigured();
    void connectDB().catch((error) => {
      console.error('Error al conectar con la base de datos:', error);
    });

    app.listen(PORT, async () => {
      console.log(`Servidor corriendo en puerto ${PORT}`);
      console.log(`Entorno: ${process.env.NODE_ENV || 'development'}`);

      // 🚀 VERIFICACIÓN E INYECCIÓN AUTOMÁTICA DE LA COLUMNA "estado"
      try {
        const sequelizeInstance = db.sequelize;
        if (sequelizeInstance) {
          const queryInterface = sequelizeInstance.getQueryInterface();
          
          const tableDefinition = await queryInterface.describeTable('ganado');
          
          if (!tableDefinition.estado) {
            await queryInterface.addColumn('ganado', 'estado', {
              type: sequelizeInstance.Sequelize.STRING(50),
              allowNull: false,
              defaultValue: 'activo'
            });
            console.log('--- Migración automática exitosa: Columna "estado" añadida a la tabla ganado ---');
          }
        }
      } catch (error) {
        console.log('\n======================================================');
        console.log('Aviso de BD Local: No se pudo verificar la columna "estado".');
        console.log('Razón:', error.message);
        console.log('======================================================\n');
      }

      // 🚀 INICIALIZACIÓN DE FINCA BASE LODANA, PERÍMETRO Y VINCULACIÓN MULTI-TENANCY
      try {
        const { initFincaBase } = require('./scripts/initFincaBase');
        await initFincaBase();
      } catch (seedError) {
        console.log('Aviso: No se pudo inicializar la finca base:', seedError.message);
      }
    });
  }
} 

module.exports = app;
>>>>>>> 05e741b515430e6cda6f87856e242a4234a7f878
