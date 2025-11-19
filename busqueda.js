const express = require('express');
const router = express.Router();
const db = require('./conexion').db;

// Búsqueda global en todas las tablas
router.get('/global', (req, res) => {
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

        // Búsqueda en competencias internas
        const competenciasInternasQuery = `
            SELECT 
                ci.id,
                ci.nombre_competencia,
                d.nombre_disciplina,
                sl.nombre as semestre_local,
                sv.nombre as semestre_visitante,
                ci.fecha_competencia,
                'competencia_interna' as tipo
            FROM competencias_internas ci
            JOIN disciplinas d ON ci.id_disciplina = d.id_disciplina
            JOIN semestres sl ON ci.semestre_local_id = sl.id
            JOIN semestres sv ON ci.semestre_visitante_id = sv.id
            WHERE ci.nombre_competencia LIKE ? OR d.nombre_disciplina LIKE ? 
               OR sl.nombre LIKE ? OR sv.nombre LIKE ?
        `;

        // Búsqueda en competencias externas
        const competenciasExternasQuery = `
            SELECT 
                ce.id_competencia,
                ce.nombre_competencia,
                d.nombre_disciplina,
                ce.equipo_rival,
                ce.universidad_rival,
                ce.fecha_competencia,
                'competencia_externa' as tipo
            FROM competencias_externas ce
            JOIN disciplinas d ON ce.id_disciplina = d.id_disciplina
            WHERE ce.nombre_competencia LIKE ? OR d.nombre_disciplina LIKE ? 
               OR ce.equipo_rival LIKE ? OR ce.universidad_rival LIKE ?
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
            }),
            new Promise((resolve, reject) => {
                db.query(competenciasInternasQuery, [searchTerm, searchTerm, searchTerm, searchTerm], (err, results) => {
                    if (err) {
                        console.error('Error en búsqueda de competencias internas:', err);
                        reject(err);
                    } else {
                        console.log(`✅ Competencias internas encontradas: ${results.length}`);
                        resolve(results);
                    }
                });
            }),
            new Promise((resolve, reject) => {
                db.query(competenciasExternasQuery, [searchTerm, searchTerm, searchTerm, searchTerm], (err, results) => {
                    if (err) {
                        console.error('Error en búsqueda de competencias externas:', err);
                        reject(err);
                    } else {
                        console.log(`✅ Competencias externas encontradas: ${results.length}`);
                        resolve(results);
                    }
                });
            })
        ]).then(([atletas, entrenadores, disciplinas, horarios, noticias, competenciasInternas, competenciasExternas]) => {
            
            const resultados = {
                atletas: atletas || [],
                entrenadores: entrenadores || [],
                disciplinas: disciplinas || [],
                horarios: horarios || [],
                noticias: noticias || [],
                competenciasInternas: competenciasInternas || [],
                competenciasExternas: competenciasExternas || []
            };

            console.log(`🎯 Búsqueda completada para: "${q}"`);
            console.log(`📊 Resultados:`, {
                atletas: resultados.atletas.length,
                entrenadores: resultados.entrenadores.length,
                disciplinas: resultados.disciplinas.length,
                horarios: resultados.horarios.length,
                noticias: resultados.noticias.length,
                competenciasInternas: resultados.competenciasInternas.length,
                competenciasExternas: resultados.competenciasExternas.length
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
router.get('/:tipo', (req, res) => {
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

            case 'competencias-internas':
                query = `
                    SELECT 
                        ci.id,
                        ci.nombre_competencia,
                        d.nombre_disciplina,
                        sl.nombre as semestre_local,
                        sv.nombre as semestre_visitante,
                        ci.fecha_competencia,
                        ci.estado
                    FROM competencias_internas ci
                    JOIN disciplinas d ON ci.id_disciplina = d.id_disciplina
                    JOIN semestres sl ON ci.semestre_local_id = sl.id
                    JOIN semestres sv ON ci.semestre_visitante_id = sv.id
                    WHERE ci.nombre_competencia LIKE ? OR d.nombre_disciplina LIKE ? 
                       OR sl.nombre LIKE ? OR sv.nombre LIKE ?
                `;
                params = [searchTerm, searchTerm, searchTerm, searchTerm];
                break;

            case 'competencias-externas':
                query = `
                    SELECT 
                        ce.id_competencia,
                        ce.nombre_competencia,
                        d.nombre_disciplina,
                        ce.equipo_rival,
                        ce.universidad_rival,
                        ce.fecha_competencia,
                        ce.estado
                    FROM competencias_externas ce
                    JOIN disciplinas d ON ce.id_disciplina = d.id_disciplina
                    WHERE ce.nombre_competencia LIKE ? OR d.nombre_disciplina LIKE ? 
                       OR ce.equipo_rival LIKE ? OR ce.universidad_rival LIKE ?
                `;
                params = [searchTerm, searchTerm, searchTerm, searchTerm];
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

module.exports = router;