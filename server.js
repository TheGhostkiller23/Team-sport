// server.js - SISTEMA COMPLETO UNIVERSITARIO CON TODAS LAS FUNCIONALIDADES

const express = require('express');
const path = require('path');
const cors = require('cors'); 

const conexion = require('./conexion'); 
const db = conexion.db; 

const authRoutes = require('./authRoutes'); 

const app = express();
const PORT = process.env.PORT || 5000;

// ----------------------------------------------------
// MIDDLEWARE
// ----------------------------------------------------
const corsOptions = {
    origin: ['http://localhost:3000', 'http://localhost:3001'],
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    credentials: true,
    optionsSuccessStatus: 204
};

app.use(cors(corsOptions)); 
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json({ limit: '10mb' })); 
app.use(express.urlencoded({ extended: true }));

// ----------------------------------------------------
// MIDDLEWARE DE LOGS
// ----------------------------------------------------
app.use((req, res, next) => {
    console.log(`🌐 ${req.method} ${req.path} - ${new Date().toLocaleString()}`);
    next();
});

// ----------------------------------------------------
// MIDDLEWARE DE AUTENTICACIÓN
// ----------------------------------------------------
const requireAuth = (req, res, next) => {
    const token = req.headers['authorization']?.replace('Bearer ', '');

    if (!token) {
        return res.status(401).json({ error: 'Acceso denegado. Se requiere autenticación.' });
    }

    conexion.obtenerSesionActiva(token, (err, sesion) => {
        if (err) {
            console.error('Error al verificar sesión:', err);
            return res.status(500).json({ error: 'Error del servidor al verificar sesión.' });
        }
        if (!sesion) {
            return res.status(401).json({ error: 'Sesión inválida o expirada.' });
        }

        req.user = sesion; 
        next(); 
    });
};

// ----------------------------------------------------
// RUTAS DE AUTENTICACIÓN
// ----------------------------------------------------
app.use('/api/auth', authRoutes); 

// ----------------------------------------------------
// RUTAS DE BÚSQUEDA (INTEGRADAS DIRECTAMENTE)
// ----------------------------------------------------

// Búsqueda global en todas las tablas
app.get('/api/busqueda/global', (req, res) => {
    try {
        const { q } = req.query;
        
        if (!q || q.trim() === '') {
            return res.status(400).json({ error: 'Término de búsqueda requerido' });
        }

        const searchTerm = `%${q}%`;
        console.log(`🔍 Buscando: ${q}`);

        // Búsqueda en atletas
        const atletasQuery = `
            SELECT 
                a.cedula, 
                a.nombre, 
                a.apellido, 
                a.carrera, 
                a.semestre,
                d.nombre_disciplina as disciplina,
                CONCAT(e.nombre, ' ', e.apellido) as entrenador,
                'atleta' as tipo
            FROM atletas a
            LEFT JOIN atleta_disciplina ad ON a.cedula = ad.atleta_cedula
            LEFT JOIN disciplinas d ON ad.disciplina_id = d.id_disciplina
            LEFT JOIN entrenador e ON a.entrenador_id = e.id
            WHERE a.cedula LIKE ? OR a.nombre LIKE ? OR a.apellido LIKE ? 
               OR a.carrera LIKE ? OR d.nombre_disciplina LIKE ?
        `;

        // Búsqueda en entrenadores
        const entrenadoresQuery = `
            SELECT 
                id,
                cedula,
                nombre,
                apellido,
                disciplina,
                telefono,
                'entrenador' as tipo
            FROM entrenador 
            WHERE cedula LIKE ? OR nombre LIKE ? OR apellido LIKE ? OR disciplina LIKE ?
        `;

        // Búsqueda en disciplinas
        const disciplinasQuery = `
            SELECT 
                id_disciplina,
                nombre_disciplina,
                'disciplina' as tipo
            FROM disciplinas 
            WHERE nombre_disciplina LIKE ?
        `;

        // Búsqueda en horarios
        const horariosQuery = `
            SELECT 
                ch.id_carga,
                d.nombre_disciplina,
                ch.dia_semana,
                TIME_FORMAT(ch.hora_inicio, '%H:%i') as hora_inicio,
                TIME_FORMAT(ch.hora_fin, '%H:%i') as hora_fin,
                ch.lugar_entrenamiento,
                'horario' as tipo
            FROM carga_horaria ch
            JOIN disciplinas d ON ch.id_disciplina = d.id_disciplina
            WHERE d.nombre_disciplina LIKE ? OR ch.dia_semana LIKE ? OR ch.lugar_entrenamiento LIKE ?
        `;

        // Búsqueda en noticias
        const noticiasQuery = `
            SELECT 
                id_noticia,
                titulo,
                contenido,
                tipo,
                destacada,
                fecha_publicacion,
                'noticia' as tipo
            FROM noticias 
            WHERE titulo LIKE ? OR contenido LIKE ? OR tipo LIKE ?
        `;

        // Ejecutar todas las consultas en paralelo
        Promise.all([
            new Promise((resolve, reject) => {
                db.query(atletasQuery, [searchTerm, searchTerm, searchTerm, searchTerm, searchTerm], (err, results) => {
                    if (err) {
                        console.error('Error en búsqueda de atletas:', err);
                        reject(err);
                    } else {
                        console.log(`✅ Atletas encontrados: ${results.length}`);
                        resolve(results);
                    }
                });
            }),
            new Promise((resolve, reject) => {
                db.query(entrenadoresQuery, [searchTerm, searchTerm, searchTerm, searchTerm], (err, results) => {
                    if (err) {
                        console.error('Error en búsqueda de entrenadores:', err);
                        reject(err);
                    } else {
                        console.log(`✅ Entrenadores encontrados: ${results.length}`);
                        resolve(results);
                    }
                });
            }),
            new Promise((resolve, reject) => {
                db.query(disciplinasQuery, [searchTerm], (err, results) => {
                    if (err) {
                        console.error('Error en búsqueda de disciplinas:', err);
                        reject(err);
                    } else {
                        console.log(`✅ Disciplinas encontradas: ${results.length}`);
                        resolve(results);
                    }
                });
            }),
            new Promise((resolve, reject) => {
                db.query(horariosQuery, [searchTerm, searchTerm, searchTerm], (err, results) => {
                    if (err) {
                        console.error('Error en búsqueda de horarios:', err);
                        reject(err);
                    } else {
                        console.log(`✅ Horarios encontrados: ${results.length}`);
                        resolve(results);
                    }
                });
            }),
            new Promise((resolve, reject) => {
                db.query(noticiasQuery, [searchTerm, searchTerm, searchTerm], (err, results) => {
                    if (err) {
                        console.error('Error en búsqueda de noticias:', err);
                        reject(err);
                    } else {
                        console.log(`✅ Noticias encontradas: ${results.length}`);
                        resolve(results);
                    }
                });
            })
        ]).then(([atletas, entrenadores, disciplinas, horarios, noticias]) => {
            
            const resultados = {
                atletas: atletas || [],
                entrenadores: entrenadores || [],
                disciplinas: disciplinas || [],
                horarios: horarios || [],
                noticias: noticias || []
            };

            console.log(`🎯 Búsqueda completada para: "${q}"`);
            console.log(`📊 Resultados:`, {
                atletas: resultados.atletas.length,
                entrenadores: resultados.entrenadores.length,
                disciplinas: resultados.disciplinas.length,
                horarios: resultados.horarios.length,
                noticias: resultados.noticias.length
            });

            res.json({
                success: true,
                termino: q,
                resultados
            });

        }).catch(error => {
            console.error('❌ Error en búsqueda global:', error);
            res.status(500).json({ 
                success: false, 
                error: 'Error interno del servidor' 
            });
        });

    } catch (error) {
        console.error('❌ Error en búsqueda global:', error);
        res.status(500).json({ 
            success: false, 
            error: 'Error interno del servidor' 
        });
    }
});

// Búsqueda específica por tipo
app.get('/api/busqueda/:tipo', (req, res) => {
    try {
        const { tipo } = req.params;
        const { q } = req.query;

        if (!q || q.trim() === '') {
            return res.status(400).json({ error: 'Término de búsqueda requerido' });
        }

        const searchTerm = `%${q}%`;
        let query = '';
        let params = [];

        switch (tipo) {
            case 'atletas':
                query = `
                    SELECT 
                        a.cedula, a.nombre, a.apellido, a.carrera, a.semestre,
                        d.nombre_disciplina as disciplina,
                        CONCAT(e.nombre, ' ', e.apellido) as entrenador
                    FROM atletas a
                    LEFT JOIN atleta_disciplina ad ON a.cedula = ad.atleta_cedula
                    LEFT JOIN disciplinas d ON ad.disciplina_id = d.id_disciplina
                    LEFT JOIN entrenador e ON a.entrenador_id = e.id
                    WHERE a.cedula LIKE ? OR a.nombre LIKE ? OR a.apellido LIKE ? 
                       OR a.carrera LIKE ? OR d.nombre_disciplina LIKE ?
                `;
                params = [searchTerm, searchTerm, searchTerm, searchTerm, searchTerm];
                break;

            case 'entrenadores':
                query = `
                    SELECT id, cedula, nombre, apellido, disciplina, telefono
                    FROM entrenador 
                    WHERE cedula LIKE ? OR nombre LIKE ? OR apellido LIKE ? OR disciplina LIKE ?
                `;
                params = [searchTerm, searchTerm, searchTerm, searchTerm];
                break;

            case 'disciplinas':
                query = `
                    SELECT id_disciplina, nombre_disciplina
                    FROM disciplinas 
                    WHERE nombre_disciplina LIKE ?
                `;
                params = [searchTerm];
                break;

            case 'horarios':
                query = `
                    SELECT 
                        ch.id_carga,
                        d.nombre_disciplina,
                        ch.dia_semana,
                        TIME_FORMAT(ch.hora_inicio, '%H:%i') as hora_inicio,
                        TIME_FORMAT(ch.hora_fin, '%H:%i') as hora_fin,
                        ch.lugar_entrenamiento
                    FROM carga_horaria ch
                    JOIN disciplinas d ON ch.id_disciplina = d.id_disciplina
                    WHERE d.nombre_disciplina LIKE ? OR ch.dia_semana LIKE ? OR ch.lugar_entrenamiento LIKE ?
                `;
                params = [searchTerm, searchTerm, searchTerm];
                break;

            case 'noticias':
                query = `
                    SELECT id_noticia, titulo, contenido, tipo, destacada, fecha_publicacion
                    FROM noticias 
                    WHERE titulo LIKE ? OR contenido LIKE ? OR tipo LIKE ?
                `;
                params = [searchTerm, searchTerm, searchTerm];
                break;

            default:
                return res.status(400).json({ error: 'Tipo de búsqueda no válido' });
        }

        console.log(`🔍 Buscando ${tipo}: ${q}`);
        
        db.query(query, params, (err, results) => {
            if (err) {
                console.error(`❌ Error en búsqueda de ${tipo}:`, err);
                return res.status(500).json({ error: 'Error interno del servidor' });
            }

            console.log(`✅ ${tipo} encontrados: ${results.length}`);
            
            res.json({
                success: true,
                termino: q,
                tipo: tipo,
                resultados: results
            });
        });

    } catch (error) {
        console.error(`❌ Error en búsqueda de ${tipo}:`, error);
        res.status(500).json({ 
            success: false, 
            error: 'Error interno del servidor' 
        });
    }
});

// ----------------------------------------------------
// RUTA DE INICIO
// ----------------------------------------------------
app.get('/api', (req, res) => {
    res.json({ 
        message: '🚀 API del Sistema Deportivo IUJO funcionando correctamente',
        version: '2.0.0',
        timestamp: new Date().toISOString(),
        endpoints: {
            auth: '/api/auth',
            atletas: '/api/atletas',
            profesores: '/api/profesores',
            torneos: '/api/torneos',
            noticias: '/api/noticias',
            dashboard: '/api/dashboard',
            busqueda: '/api/busqueda',
            competencias: '/api/competencias',
            resultados: '/api/resultados',
            estadisticas: '/api/estadisticas',
            disciplinas: '/api/disciplinas',
            'competencias-internas': '/api/competencias-internas',
            'competencias-externas': '/api/competencias-externas',
            'resultados-consolidados': '/api/resultados-consolidados',
            'equipos-externos': '/api/equipos-externos',
            semestres: '/api/semestres',
            'estadisticas-equipos': '/api/estadisticas-equipos'
        }
    });
});

// ----------------------------------------------------
// RUTAS DE DASHBOARD Y ESTADÍSTICAS
// ----------------------------------------------------
app.get('/api/dashboard/estadisticas', requireAuth, (req, res) => {
    conexion.obtenerEstadisticasDashboard((err, estadisticas) => {
        if (err) {
            console.error('Error al obtener estadísticas:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        res.json(estadisticas);
    });
});

// ----------------------------------------------------
// RUTAS DE ENTRENADORES (CRUD COMPLETO)
// ----------------------------------------------------

// Obtener todos los entrenadores
app.get('/api/entrenadores', (req, res) => {
    const sql = 'SELECT id, cedula, nombre, apellido, disciplina, telefono FROM entrenador ORDER BY nombre, apellido';
    db.query(sql, (err, results) => {
        if (err) {
            console.error('Error al obtener entrenadores:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        res.json(results);
    });
});

// Crear nuevo entrenador
app.post('/api/entrenadores', requireAuth, (req, res) => {
    const { cedula, nombre, apellido, disciplina, telefono } = req.body;
    
    if (!cedula || !nombre || !apellido || !disciplina) {
        return res.status(400).json({ error: 'Cédula, nombre, apellido y disciplina son obligatorios.' });
    }

    const sql = 'INSERT INTO entrenador (cedula, nombre, apellido, disciplina, telefono) VALUES (?, ?, ?, ?, ?)';
    
    db.query(sql, [cedula, nombre, apellido, disciplina, telefono], (err, result) => {
        if (err) {
            if (err.code === 'ER_DUP_ENTRY') {
                return res.status(409).json({ error: 'Ya existe un entrenador con esta cédula.' });
            }
            console.error('Error al crear entrenador:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        res.status(201).json({ 
            message: 'Entrenador creado con éxito.',
            id: result.insertId 
        });
    });
});

// Actualizar entrenador
app.put('/api/entrenadores/:id', requireAuth, (req, res) => {
    const { id } = req.params;
    const { cedula, nombre, apellido, disciplina, telefono } = req.body;

    const sql = 'UPDATE entrenador SET cedula = ?, nombre = ?, apellido = ?, disciplina = ?, telefono = ? WHERE id = ?';
    
    db.query(sql, [cedula, nombre, apellido, disciplina, telefono, id], (err, result) => {
        if (err) {
            console.error('Error al actualizar entrenador:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Entrenador no encontrado.' });
        }
        res.json({ message: 'Entrenador actualizado con éxito.' });
    });
});

// Eliminar entrenador
app.delete('/api/entrenadores/:id', requireAuth, (req, res) => {
    const { id } = req.params;

    const sql = 'DELETE FROM entrenador WHERE id = ?';
    db.query(sql, [id], (err, result) => {
        if (err) {
            console.error('Error al eliminar entrenador:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Entrenador no encontrado.' });
        }
        res.json({ message: 'Entrenador eliminado con éxito.' });
    });
});

// ----------------------------------------------------
// RUTAS DE GESTIÓN DE DISCIPLINAS MEJORADAS
// ----------------------------------------------------

// Obtener disciplinas con estadísticas
app.get('/api/disciplinas/estadisticas', (req, res) => {
    const sql = `
        SELECT 
            d.*,
            COUNT(DISTINCT a.cedula) as total_atletas,
            COUNT(DISTINCT e.id) as total_entrenadores,
            COUNT(DISTINCT t.id_torneo) as torneos_activos,
            COUNT(DISTINCT ce.id_competencia) as competencias_externas
        FROM disciplinas d
        LEFT JOIN atleta_disciplina ad ON d.id_disciplina = ad.disciplina_id
        LEFT JOIN atletas a ON ad.atleta_cedula = a.cedula
        LEFT JOIN entrenador e ON e.disciplina = d.nombre_disciplina
        LEFT JOIN torneos t ON d.id_disciplina = t.id_disciplina AND t.estado = 'en_curso'
        LEFT JOIN competencias_externas ce ON d.id_disciplina = ce.id_disciplina
        GROUP BY d.id_disciplina
        ORDER BY d.nombre_disciplina
    `;
    
    db.query(sql, (err, results) => {
        if (err) {
            console.error('Error al obtener disciplinas con estadísticas:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        res.json(results);
    });
});

// ----------------------------------------------------
// RUTAS DE COMPETENCIAS INTERNAS (SEMESTRE vs SEMESTRE)
// ----------------------------------------------------

// Obtener competencias internas
app.get('/api/competencias-internas', (req, res) => {
    const sql = `
        SELECT 
            ci.*,
            d.nombre_disciplina,
            sl.nombre as semestre_local_nombre,
            sv.nombre as semestre_visitante_nombre
        FROM competencias_internas ci
        JOIN disciplinas d ON ci.id_disciplina = d.id_disciplina
        JOIN semestres sl ON ci.semestre_local_id = sl.id
        JOIN semestres sv ON ci.semestre_visitante_id = sv.id
        ORDER BY ci.fecha_competencia DESC
    `;
    
    db.query(sql, (err, results) => {
        if (err) {
            console.error('Error al obtener competencias internas:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        res.json(results);
    });
});

// Crear competencia interna
app.post('/api/competencias-internas', requireAuth, (req, res) => {
    const {
        nombre_competencia,
        id_disciplina,
        semestre_local_id,
        semestre_visitante_id,
        fecha_competencia,
        lugar,
        tipo_competencia
    } = req.body;
    
    if (!nombre_competencia || !id_disciplina || !semestre_local_id || !semestre_visitante_id) {
        return res.status(400).json({ error: 'Nombre, disciplina y semestres son obligatorios.' });
    }

    const sql = `
        INSERT INTO competencias_internas 
        (nombre_competencia, id_disciplina, semestre_local_id, semestre_visitante_id, fecha_competencia, lugar, tipo_competencia) 
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
        nombre_competencia,
        id_disciplina,
        semestre_local_id,
        semestre_visitante_id,
        fecha_competencia,
        lugar,
        tipo_competencia || 'amistoso'
    ], (err, result) => {
        if (err) {
            console.error('Error al crear competencia interna:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        res.status(201).json({
            message: 'Competencia interna creada con éxito.',
            id_competencia: result.insertId
        });
    });
});

// Actualizar resultado de competencia interna
app.put('/api/competencias-internas/:id/resultado', requireAuth, (req, res) => {
    const { id } = req.params;
    const { resultado_local, resultado_visitante, ganador, estado } = req.body;

    const sql = `
        UPDATE competencias_internas 
        SET resultado_local = ?, resultado_visitante = ?, ganador = ?, estado = ?, fecha_actualizacion = NOW() 
        WHERE id = ?
    `;
    
    db.query(sql, [resultado_local, resultado_visitante, ganador, estado, id], (err, result) => {
        if (err) {
            console.error('Error al actualizar resultado:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Competencia no encontrada.' });
        }
        res.json({ message: 'Resultado actualizado con éxito.' });
    });
});

// ----------------------------------------------------
// RUTAS DE COMPETENCIAS EXTERNAS (IUJO vs UNIVERSIDADES)
// ----------------------------------------------------

// Obtener competencias externas
app.get('/api/competencias-externas', (req, res) => {
    const sql = `
        SELECT ce.*, d.nombre_disciplina 
        FROM competencias_externas ce 
        JOIN disciplinas d ON ce.id_disciplina = d.id_disciplina 
        ORDER BY ce.fecha_competencia DESC
    `;
    db.query(sql, (err, results) => {
        if (err) {
            console.error('Error al obtener competencias externas:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        res.json(results);
    });
});

// Crear competencia externa
app.post('/api/competencias-externas', requireAuth, (req, res) => {
    const { 
        nombre_competencia, 
        id_disciplina, 
        equipo_rival, 
        universidad_rival, 
        fecha_competencia, 
        lugar,
        tipo_competencia
    } = req.body;
    
    if (!nombre_competencia || !id_disciplina || !equipo_rival || !fecha_competencia) {
        return res.status(400).json({ error: 'Nombre, disciplina, equipo rival y fecha son obligatorios.' });
    }

    const sql = `
        INSERT INTO competencias_externas 
        (nombre_competencia, id_disciplina, equipo_rival, universidad_rival, fecha_competencia, lugar, tipo_competencia) 
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
        nombre_competencia, 
        id_disciplina, 
        equipo_rival, 
        universidad_rival, 
        fecha_competencia, 
        lugar,
        tipo_competencia || 'amistoso'
    ], (err, result) => {
        if (err) {
            console.error('Error al crear competencia externa:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        res.status(201).json({ 
            message: 'Competencia externa creada con éxito.',
            id_competencia: result.insertId 
        });
    });
});

// Actualizar resultado de competencia externa
app.put('/api/competencias-externas/:id/resultado', requireAuth, (req, res) => {
    const { id } = req.params;
    const { resultado_iujo, resultado_rival, ganador, estado } = req.body;

    const sql = `
        UPDATE competencias_externas 
        SET resultado_iujo = ?, resultado_rival = ?, ganador = ?, estado = ?, fecha_actualizacion = NOW() 
        WHERE id_competencia = ?
    `;
    
    db.query(sql, [resultado_iujo, resultado_rival, ganador, estado, id], (err, result) => {
        if (err) {
            console.error('Error al actualizar resultado:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Competencia no encontrada.' });
        }
        res.json({ message: 'Resultado actualizado con éxito.' });
    });
});

// ----------------------------------------------------
// RUTAS DE RESULTADOS CONSOLIDADOS (TODAS LAS DISCIPLINAS)
// ----------------------------------------------------

// Obtener resultados consolidados
app.get('/api/resultados-consolidados', (req, res) => {
    const { disciplina, tipo, fecha_inicio, fecha_fin } = req.query;
    
    let sql = `
        SELECT 
            'externa' as tipo_competencia,
            ce.id_competencia as id,
            ce.nombre_competencia as evento,
            d.nombre_disciplina,
            'IUJO' as equipo_local,
            ce.equipo_rival as equipo_visitante,
            ce.resultado_iujo as resultado_local,
            ce.resultado_rival as resultado_visitante,
            ce.fecha_competencia as fecha,
            ce.lugar,
            ce.ganador,
            NULL as semestre_local,
            NULL as semestre_visitante
        FROM competencias_externas ce
        JOIN disciplinas d ON ce.id_disciplina = d.id_disciplina
        WHERE ce.estado = 'finalizado'
        
        UNION ALL
        
        SELECT 
            'interna' as tipo_competencia,
            ci.id as id,
            ci.nombre_competencia as evento,
            d.nombre_disciplina,
            sl.nombre as equipo_local,
            sv.nombre as equipo_visitante,
            ci.resultado_local,
            ci.resultado_visitante,
            ci.fecha_competencia as fecha,
            ci.lugar,
            ci.ganador,
            sl.nombre as semestre_local,
            sv.nombre as semestre_visitante
        FROM competencias_internas ci
        JOIN disciplinas d ON ci.id_disciplina = d.id_disciplina
        JOIN semestres sl ON ci.semestre_local_id = sl.id
        JOIN semestres sv ON ci.semestre_visitante_id = sv.id
        WHERE ci.estado = 'finalizado'
        
        ORDER BY fecha DESC
    `;
    
    db.query(sql, (err, results) => {
        if (err) {
            console.error('Error al obtener resultados consolidados:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        res.json(results);
    });
});

// ----------------------------------------------------
// RUTAS DE EQUIPOS EXTERNOS (UNIVERSIDADES)
// ----------------------------------------------------

// Obtener equipos externos
app.get('/api/equipos-externos', (req, res) => {
    const sql = 'SELECT * FROM equipos_externos WHERE activo = 1 ORDER BY nombre';
    db.query(sql, (err, results) => {
        if (err) {
            console.error('Error al obtener equipos externos:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        res.json(results);
    });
});

// Crear equipo externo
app.post('/api/equipos-externos', requireAuth, (req, res) => {
    const { nombre, tipo, ciudad, contacto, telefono, email } = req.body;
    
    if (!nombre || !tipo) {
        return res.status(400).json({ error: 'Nombre y tipo son obligatorios.' });
    }

    const sql = `
        INSERT INTO equipos_externos (nombre, tipo, ciudad, contacto, telefono, email) 
        VALUES (?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [nombre, tipo, ciudad, contacto, telefono, email], (err, result) => {
        if (err) {
            console.error('Error al crear equipo externo:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        res.status(201).json({
            message: 'Equipo externo creado con éxito.',
            id: result.insertId
        });
    });
});

// ----------------------------------------------------
// RUTAS DE SEMESTRES
// ----------------------------------------------------

// Obtener semestres
app.get('/api/semestres', (req, res) => {
    const sql = 'SELECT * FROM semestres WHERE activo = 1 ORDER BY nombre';
    db.query(sql, (err, results) => {
        if (err) {
            console.error('Error al obtener semestres:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        res.json(results);
    });
});

// ----------------------------------------------------
// RUTAS DE ESTADÍSTICAS POR EQUIPO
// ----------------------------------------------------

// Obtener estadísticas por equipo y disciplina
app.get('/api/estadisticas-equipos', (req, res) => {
    const sql = `
        SELECT 
            d.nombre_disciplina,
            COUNT(DISTINCT a.cedula) as total_atletas,
            COUNT(DISTINCT ce.id_competencia) as partidos_externos,
            COUNT(DISTINCT ci.id) as partidos_internos,
            SUM(CASE WHEN ce.ganador = 'IUJO' THEN 1 ELSE 0 END) as victorias_externas,
            SUM(CASE WHEN ce.ganador = 'rival' THEN 1 ELSE 0 END) as derrotas_externas,
            SUM(CASE WHEN ce.ganador = 'empate' THEN 1 ELSE 0 END) as empates_externos
        FROM disciplinas d
        LEFT JOIN atleta_disciplina ad ON d.id_disciplina = ad.disciplina_id
        LEFT JOIN atletas a ON ad.atleta_cedula = a.cedula
        LEFT JOIN competencias_externas ce ON d.id_disciplina = ce.id_disciplina AND ce.estado = 'finalizado'
        LEFT JOIN competencias_internas ci ON d.id_disciplina = ci.id_disciplina AND ci.estado = 'finalizado'
        GROUP BY d.id_disciplina, d.nombre_disciplina
        ORDER BY d.nombre_disciplina
    `;
    
    db.query(sql, (err, results) => {
        if (err) {
            console.error('Error al obtener estadísticas de equipos:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        res.json(results);
    });
});

// ----------------------------------------------------
// RUTAS DE TORNEOS (EXISTENTES)
// ----------------------------------------------------
app.get('/api/torneos', (req, res) => {
    conexion.obtenerTorneos((err, results) => {
        if (err) {
            console.error('Error al obtener torneos:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        res.json(results);
    });
});

app.post('/api/torneos', requireAuth, (req, res) => {
    const { nombre_torneo, descripcion, id_disciplina, fecha_inicio, fecha_fin, lugar, premios } = req.body;
    
    if (!nombre_torneo || !id_disciplina || !fecha_inicio || !fecha_fin || !lugar) {
        return res.status(400).json({ error: 'Nombre, disciplina, fechas y lugar son obligatorios.' });
    }

    const torneoData = { nombre_torneo, descripcion, id_disciplina, fecha_inicio, fecha_fin, lugar, premios };
    
    conexion.crearTorneo(torneoData, (err, result) => {
        if (err) {
            console.error('Error al crear torneo:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        res.status(201).json(result);
    });
});

app.get('/api/torneos/:id/equipos', (req, res) => {
    const { id } = req.params;
    
    conexion.obtenerEquiposPorTorneo(id, (err, results) => {
        if (err) {
            console.error('Error al obtener equipos del torneo:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        res.json(results);
    });
});

// ----------------------------------------------------
// RUTAS EXISTENTES (MANTENIDAS)
// ----------------------------------------------------

// Disciplinas
app.get('/api/disciplinas', (req, res) => {
    conexion.obtenerDisciplinas((err, results) => {
        if (err) {
            console.error('Error al obtener disciplinas:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        res.json(results);
    });
});

// Atletas (CRUD completo)
app.get('/api/atletas', (req, res) => {
    conexion.obtenerListadoAtletas((err, results) => { 
        if (err) {
            console.error('Error al obtener atletas:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' }); 
        }
        res.json(results);
    });
});

app.post('/api/atletas', requireAuth, (req, res) => { 
    const { cedula, nombre, apellido, carrera, semestre, entrenador_id, disciplinasIds } = req.body;
    
    const dIds = Array.isArray(disciplinasIds) ? disciplinasIds.map(Number) : [];
    const atletaData = { cedula, nombre, apellido, carrera, semestre, entrenador_id };

    conexion.registrarAtleta(atletaData, dIds, (err, message) => {
        if (err) {
            if (err.message && err.message.includes('Ya existe')) {
                return res.status(409).json({ error: err.message });
            }
            console.error('Error al registrar atleta:', err);
            return res.status(500).json({ error: 'Error al registrar el atleta.' });
        }
        res.status(201).json({ message: message });
    });
});

app.get('/api/atletas/:cedula', (req, res) => {
    const cedula = req.params.cedula;
    conexion.obtenerAtletaPorCedula(cedula, (err, atleta) => {
        if (err) {
            console.error('Error al obtener atleta:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        if (!atleta) {
            return res.status(404).json({ error: 'Atleta no encontrado.' });
        }
        res.json(atleta);
    });
});

// Actualizar atleta
app.put('/api/atletas/:cedula', requireAuth, (req, res) => {
    const cedula = req.params.cedula;
    const { nombre, apellido, carrera, semestre, entrenador_id, disciplinasIds } = req.body;
    
    const atletaData = { cedula, nombre, apellido, carrera, semestre, entrenador_id };
    const dIds = Array.isArray(disciplinasIds) ? disciplinasIds.map(Number) : [];

    conexion.actualizarAtleta(atletaData, dIds, (err, message) => {
        if (err) {
            console.error('Error al actualizar atleta:', err);
            return res.status(500).json({ error: 'Error al actualizar el atleta.' });
        }
        res.json({ message: message });
    });
});

// Eliminar atleta
app.delete('/api/atletas/:cedula', requireAuth, (req, res) => {
    const cedula = req.params.cedula;
    
    conexion.eliminarAtleta(cedula, (err, message) => {
        if (err) {
            console.error('Error al eliminar atleta:', err);
            return res.status(500).json({ error: 'Error al eliminar el atleta.' });
        }
        res.json({ message: message });
    });
});

// ----------------------------------------------------
// RUTAS DE NOTICIAS (COMPLETAS - NUEVAS)
// ----------------------------------------------------

// Obtener todas las noticias
app.get('/api/noticias', (req, res) => {
    const sql = `
        SELECT id_noticia, titulo, contenido, imagen, tipo, destacada, fecha_publicacion
        FROM noticias 
        ORDER BY fecha_publicacion DESC, id_noticia DESC
    `;
    
    db.query(sql, (err, results) => {
        if (err) {
            console.error('Error al obtener noticias:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        res.json(results);
    });
});

// Obtener noticia por ID
app.get('/api/noticias/:id', (req, res) => {
    const { id } = req.params;
    
    const sql = `
        SELECT id_noticia, titulo, contenido, imagen, tipo, destacada, fecha_publicacion
        FROM noticias 
        WHERE id_noticia = ?
    `;
    
    db.query(sql, [id], (err, results) => {
        if (err) {
            console.error('Error al obtener noticia:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        if (results.length === 0) {
            return res.status(404).json({ error: 'Noticia no encontrada.' });
        }
        res.json(results[0]);
    });
});

// Crear nueva noticia (requiere autenticación)
app.post('/api/noticias', requireAuth, (req, res) => {
    const { titulo, contenido, imagen, tipo, destacada, fecha_publicacion } = req.body;
    
    if (!titulo || !contenido) {
        return res.status(400).json({ error: 'Título y contenido son obligatorios.' });
    }

    const sql = `
        INSERT INTO noticias (titulo, contenido, imagen, tipo, destacada, fecha_publicacion) 
        VALUES (?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
        titulo, 
        contenido, 
        imagen || null, 
        tipo || 'torneo', 
        destacada || false, 
        fecha_publicacion || new Date().toISOString().split('T')[0]
    ], (err, result) => {
        if (err) {
            console.error('Error al crear noticia:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        res.status(201).json({
            message: 'Noticia creada con éxito.',
            id_noticia: result.insertId
        });
    });
});

// Actualizar noticia
app.put('/api/noticias/:id', requireAuth, (req, res) => {
    const { id } = req.params;
    const { titulo, contenido, imagen, tipo, destacada, fecha_publicacion } = req.body;

    const sql = `
        UPDATE noticias 
        SET titulo = ?, contenido = ?, imagen = ?, tipo = ?, destacada = ?, fecha_publicacion = ?
        WHERE id_noticia = ?
    `;
    
    db.query(sql, [titulo, contenido, imagen, tipo, destacada, fecha_publicacion, id], (err, result) => {
        if (err) {
            console.error('Error al actualizar noticia:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Noticia no encontrada.' });
        }
        res.json({ message: 'Noticia actualizada con éxito.' });
    });
});

// Eliminar noticia
app.delete('/api/noticias/:id', requireAuth, (req, res) => {
    const { id } = req.params;

    const sql = 'DELETE FROM noticias WHERE id_noticia = ?';
    
    db.query(sql, [id], (err, result) => {
        if (err) {
            console.error('Error al eliminar noticia:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Noticia no encontrada.' });
        }
        res.json({ message: 'Noticia eliminada con éxito.' });
    });
});

// Obtener noticias destacadas
app.get('/api/noticias/destacadas', (req, res) => {
    const sql = `
        SELECT id_noticia, titulo, contenido, imagen, tipo, destacada, fecha_publicacion
        FROM noticias 
        WHERE destacada = true
        ORDER BY fecha_publicacion DESC
        LIMIT 5
    `;
    
    db.query(sql, (err, results) => {
        if (err) {
            console.error('Error al obtener noticias destacadas:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        res.json(results);
    });
});

// Obtener noticias por tipo
app.get('/api/noticias/tipo/:tipo', (req, res) => {
    const { tipo } = req.params;
    const tiposPermitidos = ['preparacion', 'liderazgo', 'viaje', 'profesores', 'torneo', 'logro'];
    
    if (!tiposPermitidos.includes(tipo)) {
        return res.status(400).json({ error: 'Tipo de noticia no válido.' });
    }

    const sql = `
        SELECT id_noticia, titulo, contenido, imagen, tipo, destacada, fecha_publicacion
        FROM noticias 
        WHERE tipo = ?
        ORDER BY fecha_publicacion DESC
    `;
    
    db.query(sql, [tipo], (err, results) => {
        if (err) {
            console.error('Error al obtener noticias por tipo:', err);
            return res.status(500).json({ error: 'Error interno del servidor.' });
        }
        res.json(results);
    });
});

// ----------------------------------------------------
// MANEJO DE ERRORES GLOBAL
// ----------------------------------------------------
app.use((err, req, res, next) => {
    console.error('❌ Error no manejado:', err);
    res.status(500).json({ 
        error: 'Error interno del servidor',
        message: process.env.NODE_ENV === 'development' ? err.message : 'Algo salió mal'
    });
});

// Ruta no encontrada - CORREGIDO: usar express.static para archivos o manejar específicamente
app.use((req, res) => {
    res.status(404).json({ 
        error: 'Ruta no encontrada',
        path: req.originalUrl,
        method: req.method
    });
});

// ----------------------------------------------------
// INICIO DEL SERVIDOR
// ----------------------------------------------------
app.listen(PORT, () => {
    console.log(`🚀 Servidor ejecutándose en puerto ${PORT}`);
    console.log(`📊 Sistema Deportivo IUJO - Versión 2.0.0`);
    console.log(`⏰ Iniciado: ${new Date().toLocaleString()}`);
});

module.exports = app;