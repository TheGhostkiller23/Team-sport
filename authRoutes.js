// authRoutes.js - SISTEMA COMPLETO DE AUTENTICACIÓN UNIVERSITARIA

const express = require('express');
const router = express.Router();
const conexion = require('./conexion'); 
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken'); 
const crypto = require('crypto');

const saltRounds = 10;
const JWT_SECRET = process.env.JWT_SECRET || 'MI_CLAVE_SECRETA_SUPER_LARGA_12345_IUJO_2025'; 

// ----------------------------------------------------
// MIDDLEWARE PARA LOGS
// ----------------------------------------------------
const logAuthAttempt = (email, action, success = true) => {
    console.log(`🔐 ${success ? '✅' : '❌'} ${action} - Email: ${email} - ${new Date().toLocaleString()}`);
};

// ----------------------------------------------------
// RUTA: POST /registro (Solo para coordinadores)
// ----------------------------------------------------
router.post('/registro', (req, res) => { 
    const { email, password, nombre_completo, telefono, departamento, rol } = req.body; 

    if (!email || !password || !nombre_completo) {
        return res.status(400).json({ error: 'Email, contraseña y nombre completo son obligatorios.' });
    }

    // Validar formato de email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        return res.status(400).json({ error: 'Por favor ingrese un email válido.' });
    }

    // Validar longitud de contraseña
    if (password.length < 6) {
        return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
    }

    // 1. Encriptar (hashear) la contraseña
    bcrypt.hash(password, saltRounds, (err, hash) => {
        if (err) {
            console.error('Error al hashear la contraseña:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }

        // 2. Registrar usuario con rol
        const userData = {
            email,
            password: hash,
            nombre_completo,
            telefono: telefono || null,
            departamento: departamento || null,
            rol: rol || 'profesor'
        };

        registrarUsuarioConRol(userData, (err, userId) => {
            if (err) {
                if (err.code === 'ER_DUP_ENTRY') {
                    logAuthAttempt(email, 'REGISTRO', false);
                    return res.status(409).json({ error: 'El email ya está registrado en el sistema.' });
                }
                
                console.error('❌ Error al registrar usuario:', err);
                return res.status(500).json({ error: 'Error al registrar el usuario.' });
            }

            logAuthAttempt(email, 'REGISTRO', true);
            res.status(201).json({ 
                message: 'Usuario registrado con éxito en el sistema deportivo IUJO.',
                userId: userId,
                user: { email, nombre_completo, rol: userData.rol }
            });
        });
    });
});

// Función auxiliar para registro con rol
function registrarUsuarioConRol(userData, callback) {
    const { email, password, nombre_completo, telefono, departamento, rol } = userData;
    
    const sql = `INSERT INTO usuarios 
                (email, password, nombre_completo, telefono, departamento, rol) 
                VALUES (?, ?, ?, ?, ?, ?)`; 
    
    conexion.db.query(sql, [email, password, nombre_completo, telefono, departamento, rol], (err, result) => {
        if (err) return callback(err);
        callback(null, result.insertId);
    });
}

// ----------------------------------------------------
// RUTA: POST /login
// ----------------------------------------------------
router.post('/login', (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ error: 'Email y contraseña son requeridos.' });
    }

    conexion.verificarCredenciales(email, password, (err, user) => {
        if (err) {
            console.error('Error en verificarCredenciales:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        
        if (!user) {
            logAuthAttempt(email, 'LOGIN', false);
            return res.status(401).json({ error: 'Credenciales inválidas. Verifique su email y contraseña.' });
        }

        // Verificar si el usuario está activo
        if (user.activo === false || user.activo === 0) {
            logAuthAttempt(email, 'LOGIN', false);
            return res.status(403).json({ error: 'Su cuenta está desactivada. Contacte al administrador.' });
        }

        // 1. Crear el token JWT con información del rol
        const token = jwt.sign(
            { 
                id: user.id, 
                email: user.email,
                rol: user.rol,
                nombre: user.nombre_completo 
            }, 
            JWT_SECRET, 
            { expiresIn: '8h' }
        );

        // 2. Guardar la sesión en la BD
        conexion.crearSesion(user.id, token, (err) => {
            if (err) {
                console.error('Error al crear sesión:', err);
                // No retornamos error aquí para no afectar la experiencia del usuario
            }

            logAuthAttempt(email, 'LOGIN', true);
            
            // 3. Respuesta exitosa
            res.json({ 
                message: `Bienvenido(a) al Sistema Deportivo IUJO, ${user.nombre_completo || user.email}.`, 
                token: token,
                user: { 
                    id: user.id, 
                    email: user.email, 
                    nombre: user.nombre_completo,
                    rol: user.rol,
                    telefono: user.telefono,
                    departamento: user.departamento
                }
            });
        });
    });
});

// ----------------------------------------------------
// RUTA: POST /forgot-password (Recuperación)
// ----------------------------------------------------
router.post('/forgot-password', (req, res) => {
    const { email } = req.body;

    if (!email) {
        return res.status(400).json({ error: 'El email es requerido.' });
    }

    // 1. Verificar que el usuario existe
    const sql = 'SELECT id, email, nombre_completo FROM usuarios WHERE email = ? AND activo = TRUE';
    conexion.db.query(sql, [email], (err, results) => {
        if (err) {
            console.error('Error al buscar usuario:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }

        if (results.length === 0) {
            // Por seguridad, no revelamos si el email existe o no
            return res.json({ 
                message: 'Si el email existe en nuestro sistema, recibirá instrucciones para recuperar su contraseña.' 
            });
        }

        const user = results[0];
        
        // 2. Generar token de recuperación
        const resetToken = crypto.randomBytes(32).toString('hex');
        const expiraEn = new Date(Date.now() + 60 * 60 * 1000); // 1 hora

        // 3. Guardar token en la base de datos
        const insertSql = 'INSERT INTO recuperacion_passwords (usuario_id, token, expira_en) VALUES (?, ?, ?)';
        conexion.db.query(insertSql, [user.id, resetToken, expiraEn], (err) => {
            if (err) {
                console.error('Error al guardar token de recuperación:', err);
                return res.status(500).json({ error: 'Error interno del servidor.' });
            }

            // 4. En un entorno real, aquí enviarías el email
            // Por ahora, devolvemos el token en la respuesta (en producción quitar esto)
            console.log(`🔐 Token de recuperación para ${email}: ${resetToken}`);
            
            res.json({ 
                message: 'Instrucciones de recuperación enviadas a su email.',
                // En producción, eliminar esta línea:
                resetToken: resetToken 
            });
        });
    });
});

// ----------------------------------------------------
// RUTA: POST /reset-password (Restablecer)
// ----------------------------------------------------
router.post('/reset-password', (req, res) => {
    const { token, newPassword } = req.body;

    if (!token || !newPassword) {
        return res.status(400).json({ error: 'Token y nueva contraseña son requeridos.' });
    }

    if (newPassword.length < 6) {
        return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
    }

    // 1. Verificar token válido y no expirado
    const sql = `
        SELECT rp.*, u.email 
        FROM recuperacion_passwords rp 
        JOIN usuarios u ON rp.usuario_id = u.id 
        WHERE rp.token = ? AND rp.expira_en > NOW() AND rp.usado = FALSE
    `;

    conexion.db.query(sql, [token], (err, results) => {
        if (err) {
            console.error('Error al verificar token:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }

        if (results.length === 0) {
            return res.status(400).json({ error: 'Token inválido o expirado.' });
        }

        const recovery = results[0];

        // 2. Hashear nueva contraseña
        bcrypt.hash(newPassword, saltRounds, (err, hash) => {
            if (err) {
                console.error('Error al hashear nueva contraseña:', err);
                return res.status(500).json({ error: 'Error interno del servidor.' });
            }

            // 3. Actualizar contraseña del usuario
            const updateSql = 'UPDATE usuarios SET password = ?, fecha_actualizacion = NOW() WHERE id = ?';
            conexion.db.query(updateSql, [hash, recovery.usuario_id], (err) => {
                if (err) {
                    console.error('Error al actualizar contraseña:', err);
                    return res.status(500).json({ error: 'Error interno del servidor.' });
                }

                // 4. Marcar token como usado
                const markUsedSql = 'UPDATE recuperacion_passwords SET usado = TRUE WHERE token = ?';
                conexion.db.query(markUsedSql, [token], (err) => {
                    if (err) {
                        console.error('Error al marcar token como usado:', err);
                    }

                    console.log(`✅ Contraseña restablecida para: ${recovery.email}`);
                    res.json({ message: 'Contraseña restablecida con éxito. Ya puede iniciar sesión.' });
                });
            });
        });
    });
});

// ----------------------------------------------------
// RUTA: GET /profile (Perfil de usuario)
// ----------------------------------------------------
router.get('/profile', (req, res) => {
    const token = req.headers['authorization']?.replace('Bearer ', '');
    
    if (!token) {
        return res.status(401).json({ error: 'Token de autenticación requerido.' });
    }

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        
        const sql = 'SELECT id, email, nombre_completo, rol, telefono, departamento, fecha_registro FROM usuarios WHERE id = ?';
        conexion.db.query(sql, [decoded.id], (err, results) => {
            if (err) {
                console.error('Error al obtener perfil:', err);
                return res.status(500).json({ error: 'Error interno del servidor.' });
            }

            if (results.length === 0) {
                return res.status(404).json({ error: 'Usuario no encontrado.' });
            }

            res.json({ user: results[0] });
        });
    } catch (error) {
        return res.status(401).json({ error: 'Token inválido o expirado.' });
    }
});

// ----------------------------------------------------
// RUTA: POST /logout
// ----------------------------------------------------
router.post('/logout', (req, res) => {
    const token = req.headers['authorization']?.replace('Bearer ', '') || req.body.token;

    if (!token) {
        return res.status(400).json({ message: 'Token de sesión no proporcionado.' });
    }

    conexion.eliminarSesion(token, (err) => {
        if (err) {
            console.error('Error al eliminar sesión:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        res.status(200).json({ message: 'Sesión cerrada con éxito.' });
    });
});

// ----------------------------------------------------
// RUTA: GET /verify (Verificar token)
// ----------------------------------------------------
router.get('/verify', (req, res) => {
    const token = req.headers['authorization']?.replace('Bearer ', '');
    
    if (!token) {
        return res.status(401).json({ valid: false, error: 'Token no proporcionado' });
    }

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        
        // Verificar en base de datos que la sesión sigue activa
        conexion.obtenerSesionActiva(token, (err, sesion) => {
            if (err || !sesion) {
                return res.status(401).json({ valid: false, error: 'Sesión expirada' });
            }
            
            res.json({ 
                valid: true, 
                user: {
                    id: decoded.id,
                    email: decoded.email,
                    rol: decoded.rol,
                    nombre: decoded.nombre
                }
            });
        });
    } catch (error) {
        return res.status(401).json({ valid: false, error: 'Token inválido' });
    }
});

module.exports = router;