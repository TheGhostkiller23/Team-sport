// conexion.js - Módulo de Conexión a Base de Datos MySQL y Funciones CRUD/Auth

const mysql = require('mysql2');
const bcrypt = require('bcrypt');

// ------------------------------------------------------------------
// CONFIGURACIÓN DE LA BASE DE DATOS
// ------------------------------------------------------------------
const dbConfig = {
    host: 'localhost',      
    user: 'root',           
    password: '',           
    database: 'team_sport', 
    connectionLimit: 10,
    charset: 'utf8mb4'
};

// Crear el pool de conexión
const db = mysql.createPool(dbConfig);

// Probar la conexión al iniciar el módulo
db.getConnection((err, connection) => {
    if (err) {
        console.error('❌ Error fatal al conectar con la base de datos:', err);
        return; 
    }
    console.log(`✅ Pool de BD conectado correctamente. ID de hilo de prueba: ${connection.threadId}`);
    connection.release();
});

// ------------------------------------------------------------------
// FUNCIONES DE AUTENTICACIÓN
// ------------------------------------------------------------------

const registrarUsuario = (email, hashedPassword, nombreCompleto, callback) => {
    const sql = 'INSERT INTO usuarios (email, password, nombre_completo) VALUES (?, ?, ?)'; 
    
    db.query(sql, [email, hashedPassword, nombreCompleto], (err, result) => {
        if (err) {
            console.error("Error detallado de MySQL al registrar:", err);
            return callback(err); 
        }
        callback(null, result.insertId);
    });
};

const verificarCredenciales = (email, password, callback) => {
    const sql = 'SELECT id, email, password, nombre_completo, rol, activo, telefono, departamento FROM usuarios WHERE email = ?';

    db.query(sql, [email], (err, results) => {
        if (err) {
            return callback(err);
        }
        if (results.length === 0) {
            console.log(`❌ Usuario no encontrado para el email: ${email}`);
            return callback(null, null);
        }

        const user = results[0];
        
        bcrypt.compare(password, user.password, (err, isMatch) => {
            if (err) {
                return callback(err);
            }
            if (isMatch) {
                const { password, ...userData } = user;
                return callback(null, userData); 
            } else {
                console.log(`❌ Contraseña incorrecta para el email: ${email}`);
                return callback(null, null);
            }
        });
    });
};

const crearSesion = (userId, token, callback) => {
    const expiraEn = new Date(Date.now() + 8 * 60 * 60 * 1000); // 8 horas
    const sql = 'INSERT INTO sesiones (user_id, token, expira_en) VALUES (?, ?, ?)';
    db.query(sql, [userId, token, expiraEn], callback);
};

const obtenerSesionActiva = (token, callback) => {
    const sql = 'SELECT u.id, u.email, u.nombre_completo, u.rol FROM sesiones s JOIN usuarios u ON s.user_id = u.id WHERE s.token = ? AND s.expira_en > NOW()';
    db.query(sql, [token], (err, results) => {
        if (err) return callback(err);
        callback(null, results[0] || null);
    });
};

const eliminarSesion = (token, callback) => {
    const sql = 'DELETE FROM sesiones WHERE token = ?';
    db.query(sql, [token], callback);
};

// ------------------------------------------------------------------
// FUNCIONES DE GESTIÓN DE ATLETAS (CRUD)
// ------------------------------------------------------------------

const obtenerDisciplinas = (callback) => {
    const sql = 'SELECT id_disciplina, nombre_disciplina FROM disciplinas ORDER BY nombre_disciplina';
    db.query(sql, callback);
};

const obtenerListadoAtletas = (callback) => {
    const sql = `
        SELECT 
            a.cedula, a.nombre, a.apellido, a.carrera, a.semestre,
            e.nombre as entrenador_nombre,
            e.apellido as entrenador_apellido,
            GROUP_CONCAT(d.nombre_disciplina SEPARATOR ', ') AS disciplinas
        FROM atletas a
        LEFT JOIN entrenador e ON a.entrenador_id = e.id
        LEFT JOIN atleta_disciplina ad ON a.cedula = ad.atleta_cedula
        LEFT JOIN disciplinas d ON ad.disciplina_id = d.id_disciplina
        GROUP BY a.cedula, a.nombre, a.apellido, a.carrera, a.semestre, e.nombre, e.apellido
        ORDER BY a.apellido, a.nombre;
    `;
    db.query(sql, callback);
};

const registrarAtleta = (atletaData, disciplinasIds, callback) => {
    const { cedula, nombre, apellido, carrera, semestre, entrenador_id } = atletaData;
    
    db.query('SELECT cedula FROM atletas WHERE cedula = ?', [cedula], (err, results) => {
        if (err) return callback(err);
        if (results.length > 0) {
            return callback(new Error(`Ya existe un atleta con la cédula ${cedula}.`));
        }

        const sqlAtleta = 'INSERT INTO atletas (cedula, nombre, apellido, carrera, semestre, entrenador_id) VALUES (?, ?, ?, ?, ?, ?)';
        db.query(sqlAtleta, [cedula, nombre, apellido, carrera, semestre, entrenador_id], (err, result) => {
            if (err) return callback(err);

            if (disciplinasIds && disciplinasIds.length > 0) {
                const values = disciplinasIds.map(dId => [cedula, dId]);
                const sqlDisciplinas = 'INSERT INTO atleta_disciplina (atleta_cedula, disciplina_id) VALUES ?';
                db.query(sqlDisciplinas, [values], (err) => {
                    if (err) {
                        console.error('Error al insertar disciplinas de atleta:', err);
                        return callback(err);
                    }
                    callback(null, 'Atleta y disciplinas registradas con éxito.');
                });
            } else {
                callback(null, 'Atleta registrado sin disciplinas asignadas.');
            }
        });
    });
};

const eliminarAtleta = (cedula, callback) => {
    db.query('DELETE FROM atleta_disciplina WHERE atleta_cedula = ?', [cedula], (err) => {
        if (err) return callback(err);

        db.query('DELETE FROM atletas WHERE cedula = ?', [cedula], (err, result) => {
            if (err) return callback(err);
            if (result.affectedRows === 0) {
                return callback(new Error('Atleta no encontrado para eliminar.'));
            }
            callback(null, `Atleta con cédula ${cedula} eliminado con éxito.`);
        });
    });
};

const obtenerAtletaPorCedula = (cedula, callback) => {
    const sql = `
        SELECT 
            a.cedula, a.nombre, a.apellido, a.carrera, a.semestre, a.entrenador_id,
            GROUP_CONCAT(d.id_disciplina) AS disciplinas_ids,
            GROUP_CONCAT(d.nombre_disciplina) AS disciplinas_nombres
        FROM atletas a
        LEFT JOIN atleta_disciplina ad ON a.cedula = ad.atleta_cedula
        LEFT JOIN disciplinas d ON ad.disciplina_id = d.id_disciplina
        WHERE a.cedula = ?
        GROUP BY a.cedula, a.nombre, a.apellido, a.carrera, a.semestre, a.entrenador_id;
    `;
    db.query(sql, [cedula], (err, results) => {
        if (err) return callback(err);
        callback(null, results[0] || null);
    });
};

// ------------------------------------------------------------------
// NUEVAS FUNCIONES PARA TORNEOS
// ------------------------------------------------------------------

const obtenerTorneos = (callback) => {
    const sql = `
        SELECT t.*, d.nombre_disciplina 
        FROM torneos t 
        JOIN disciplinas d ON t.id_disciplina = d.id_disciplina 
        ORDER BY t.fecha_inicio DESC
    `;
    db.query(sql, callback);
};

const crearTorneo = (torneoData, callback) => {
    const { nombre_torneo, descripcion, id_disciplina, fecha_inicio, fecha_fin, lugar, premios } = torneoData;
    
    const sql = `
        INSERT INTO torneos (nombre_torneo, descripcion, id_disciplina, fecha_inicio, fecha_fin, lugar, premios) 
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [nombre_torneo, descripcion, id_disciplina, fecha_inicio, fecha_fin, lugar, premios], (err, result) => {
        if (err) return callback(err);
        callback(null, { id_torneo: result.insertId, message: 'Torneo creado con éxito' });
    });
};

const obtenerEquiposPorTorneo = (id_torneo, callback) => {
    const sql = `
        SELECT te.*, e.nombre as entrenador_nombre, e.apellido as entrenador_apellido,
               a.nombre as capitan_nombre, a.apellido as capitan_apellido
        FROM torneo_equipos te
        LEFT JOIN entrenador e ON te.id_entrenador = e.id
        LEFT JOIN atletas a ON te.atleta_capitan = a.cedula
        WHERE te.id_torneo = ?
    `;
    db.query(sql, [id_torneo], callback);
};

// ------------------------------------------------------------------
// NUEVAS FUNCIONES PARA COMPETENCIAS Y RESULTADOS
// ------------------------------------------------------------------

const obtenerCompetenciasInternas = (callback) => {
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
    db.query(sql, callback);
};

const obtenerCompetenciasExternas = (callback) => {
    const sql = `
        SELECT ce.*, d.nombre_disciplina 
        FROM competencias_externas ce 
        JOIN disciplinas d ON ce.id_disciplina = d.id_disciplina 
        ORDER BY ce.fecha_competencia DESC
    `;
    db.query(sql, callback);
};

const crearCompetenciaInterna = (competenciaData, callback) => {
    const {
        nombre_competencia,
        id_disciplina,
        semestre_local_id,
        semestre_visitante_id,
        fecha_competencia,
        lugar,
        tipo_competencia
    } = competenciaData;
    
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
        if (err) return callback(err);
        callback(null, { id_competencia: result.insertId, message: 'Competencia interna creada con éxito' });
    });
};

const crearCompetenciaExterna = (competenciaData, callback) => {
    const { 
        nombre_competencia, 
        id_disciplina, 
        equipo_rival, 
        universidad_rival, 
        fecha_competencia, 
        lugar,
        tipo_competencia
    } = competenciaData;
    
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
        if (err) return callback(err);
        callback(null, { id_competencia: result.insertId, message: 'Competencia externa creada con éxito' });
    });
};

const obtenerResultadosConsolidados = (callback) => {
    const sql = `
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
    db.query(sql, callback);
};

const obtenerEquiposExternos = (callback) => {
    const sql = 'SELECT * FROM equipos_externos WHERE activo = 1 ORDER BY nombre';
    db.query(sql, callback);
};

const obtenerSemestres = (callback) => {
    const sql = 'SELECT * FROM semestres WHERE activo = 1 ORDER BY nombre';
    db.query(sql, callback);
};

const obtenerEstadisticasEquipos = (callback) => {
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
    db.query(sql, callback);
};

// ------------------------------------------------------------------
// FUNCIONES PARA EL DASHBOARD
// ------------------------------------------------------------------

const obtenerEstadisticasDashboard = (callback) => {
    const queries = {
        totalAtletas: 'SELECT COUNT(*) as total FROM atletas',
        totalDisciplinas: 'SELECT COUNT(*) as total FROM disciplinas',
        totalProfesores: 'SELECT COUNT(*) as total FROM entrenador',
        totalNoticias: 'SELECT COUNT(*) as total FROM noticias',
        totalTorneos: 'SELECT COUNT(*) as total FROM torneos',
        totalCompetenciasInternas: 'SELECT COUNT(*) as total FROM competencias_internas WHERE estado = "finalizado"',
        totalCompetenciasExternas: 'SELECT COUNT(*) as total FROM competencias_externas WHERE estado = "finalizado"',
        atletasPorDisciplina: `
            SELECT d.nombre_disciplina, COUNT(ad.atleta_cedula) as total
            FROM disciplinas d
            LEFT JOIN atleta_disciplina ad ON d.id_disciplina = ad.disciplina_id
            GROUP BY d.id_disciplina, d.nombre_disciplina
        `
    };

    db.query(queries.totalAtletas, (err, atletasResult) => {
        if (err) return callback(err);
        
        db.query(queries.totalDisciplinas, (err, disciplinasResult) => {
            if (err) return callback(err);
            
            db.query(queries.totalProfesores, (err, profesoresResult) => {
                if (err) return callback(err);
                
                db.query(queries.totalNoticias, (err, noticiasResult) => {
                    if (err) return callback(err);
                    
                    db.query(queries.totalTorneos, (err, torneosResult) => {
                        if (err) return callback(err);
                        
                        db.query(queries.totalCompetenciasInternas, (err, compInternasResult) => {
                            if (err) return callback(err);
                            
                            db.query(queries.totalCompetenciasExternas, (err, compExternasResult) => {
                                if (err) return callback(err);
                                
                                db.query(queries.atletasPorDisciplina, (err, distribucionResult) => {
                                    if (err) return callback(err);
                                    
                                    const estadisticas = {
                                        totalAtletas: atletasResult[0].total,
                                        totalDisciplinas: disciplinasResult[0].total,
                                        totalProfesores: profesoresResult[0].total,
                                        totalNoticias: noticiasResult[0].total,
                                        totalTorneos: torneosResult[0].total,
                                        totalCompetenciasInternas: compInternasResult[0].total,
                                        totalCompetenciasExternas: compExternasResult[0].total,
                                        atletasPorDisciplina: distribucionResult
                                    };
                                    
                                    callback(null, estadisticas);
                                });
                            });
                        });
                    });
                });
            });
        });
    });
};

// Obtener todos los profesores
const obtenerProfesoresCompleto = (callback) => {
    const sql = 'SELECT id, cedula, nombre, apellido, disciplina, telefono FROM entrenador ORDER BY nombre, apellido';
    db.query(sql, callback);
};

// Obtener horarios por disciplina
const obtenerHorariosPorDisciplina = (disciplinaId, callback) => {
    const sql = `
        SELECT dia_semana, TIME_FORMAT(hora_inicio, '%H:%i') as hora_inicio, 
               TIME_FORMAT(hora_fin, '%H:%i') as hora_fin, lugar_entrenamiento
        FROM carga_horaria 
        WHERE id_disciplina = ? 
        ORDER BY FIELD(dia_semana, 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo')
    `;
    db.query(sql, [disciplinaId], callback);
};

// Obtener todos los horarios
const obtenerTodosHorarios = (callback) => {
    const sql = `
        SELECT d.nombre_disciplina, ch.dia_semana, 
               TIME_FORMAT(ch.hora_inicio, '%H:%i') as hora_inicio,
               TIME_FORMAT(ch.hora_fin, '%H:%i') as hora_fin,
               ch.lugar_entrenamiento
        FROM carga_horaria ch
        JOIN disciplinas d ON ch.id_disciplina = d.id_disciplina
        ORDER BY d.nombre_disciplina, 
                 FIELD(ch.dia_semana, 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo')
    `;
    db.query(sql, callback);
};

// ------------------------------------------------------------------
// EXPORTACIONES
// ------------------------------------------------------------------

module.exports = {
    db, 
    registrarUsuario,
    verificarCredenciales,
    crearSesion,
    obtenerSesionActiva,
    eliminarSesion,
    obtenerDisciplinas,
    obtenerListadoAtletas,
    registrarAtleta,
    eliminarAtleta,
    obtenerAtletaPorCedula,
    obtenerEstadisticasDashboard,
    obtenerProfesoresCompleto,
    obtenerHorariosPorDisciplina,
    obtenerTodosHorarios,
    obtenerTorneos,
    crearTorneo,
    obtenerEquiposPorTorneo,
    // Nuevas funciones para competencias
    obtenerCompetenciasInternas,
    obtenerCompetenciasExternas,
    crearCompetenciaInterna,
    crearCompetenciaExterna,
    obtenerResultadosConsolidados,
    obtenerEquiposExternos,
    obtenerSemestres,
    obtenerEstadisticasEquipos
};