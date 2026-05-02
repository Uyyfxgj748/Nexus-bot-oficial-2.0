const { getGrupo } = require('./database');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const fs = require('fs-extra');
const path = require('path');
const os = require('os');
const sharp = require('sharp');
const axios = require('axios');
const ffmpeg = require('fluent-ffmpeg');
const ffmpegPath = require('@ffmpeg-installer/ffmpeg').path;
ffmpeg.setFfmpegPath(ffmpegPath);
const botState = require('./botState');

function formatUptime(ms) {
    const totalSeg = Math.floor(ms / 1000);
    const dias  = Math.floor(totalSeg / 86400);
    const horas = Math.floor((totalSeg % 86400) / 3600);
    const mins  = Math.floor((totalSeg % 3600) / 60);
    const segs  = totalSeg % 60;
    if (dias > 0)  return `${dias}d ${horas}h ${mins}m`;
    if (horas > 0) return `${horas}h ${mins}m ${segs}s`;
    return `${mins}m ${segs}s`;
}

function formatSilencio(ms) {
    const segs = Math.floor(ms / 1000);
    if (segs < 60)  return `${segs}s`;
    const mins = Math.floor(segs / 60);
    if (mins < 60)  return `${mins}m ${segs % 60}s`;
    return `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

async function cmdPing(sock, jid) {
    const inicio = Date.now();
    await sock.sendMessage(jid, { text: '🏓 Pong!' });
    const ms = Date.now() - inicio;

    const silencio = formatSilencio(Date.now() - botState.ultimoMensaje);
    const uptime   = formatUptime(Date.now() - botState.startTime);

    await sock.sendMessage(jid, {
        text: `⚡ *Latencia:* ${ms}ms\n` +
              `⏱️ *Uptime:* ${uptime}\n` +
              `💬 *Último mensaje:* hace ${silencio}\n` +
              `🟢 *Estado:* ${botState.conectado ? 'Conectado' : 'Reconectando...'}`
    });
}

async function cmdStatus(sock, jid) {
    const mem    = process.memoryUsage();
    const uptime = formatUptime(Date.now() - botState.startTime);
    const silencio = formatSilencio(Date.now() - botState.ultimoMensaje);
    const ramUsed  = Math.round(mem.heapUsed  / 1024 / 1024);
    const ramTotal = Math.round(mem.heapTotal / 1024 / 1024);
    const estado   = botState.conectado ? '🟢 Online' : '🔴 Reconectando';

    const texto =
`╔══════════════════╗
║    🤖 ESTADO BOT    ║
╚══════════════════╝
${estado}
⏱️ *Uptime:* ${uptime}
💬 *Último mensaje:* hace ${silencio}
💾 *RAM:* ${ramUsed}MB / ${ramTotal}MB
🔄 *Reconexiones:* ${botState.intentosReconexion}
🐕 *Watchdog:* activo (revisa c/5 min)`;

    await sock.sendMessage(jid, { text: texto });
}

async function cmdEliminar(sock, jid, msg) {
    const quoted = msg.message?.extendedTextMessage?.contextInfo;
    if (!quoted || !quoted.stanzaId) {
        await sock.sendMessage(jid, { text: '❌ Responde al mensaje que quieres eliminar.' });
        return;
    }
    try {
        await sock.sendMessage(jid, {
            delete: {
                remoteJid: jid,
                fromMe: false,
                id: quoted.stanzaId,
                participant: quoted.participant
            }
        });
    } catch {
        await sock.sendMessage(jid, { text: '❌ No pude eliminar ese mensaje. Asegúrate de que soy administrador.' });
    }
}

async function cmdFotoPerfil(sock, jid, senderJid, mencionados) {
    const objetivo = mencionados && mencionados.length > 0 ? mencionados[0] : senderJid;
    try {
        const url = await sock.profilePictureUrl(objetivo, 'image');
        await sock.sendMessage(jid, {
            image: { url },
            caption: `🖼️ Foto de perfil de @${objetivo.split('@')[0]}`,
            mentions: [objetivo]
        });
    } catch {
        await sock.sendMessage(jid, { text: '❌ No pude obtener la foto de perfil. Es posible que sea privada.' });
    }
}

// ── #tag / #tagall / #hidetag ─────────────────────────────────────────────
// Soporta mayús/minús: #tag mayus mensaje | #tag minus mensaje
// Las menciones son invisibles (no aparece el @número en pantalla) pero notifican.
async function cmdTagAll(sock, jid, groupMetadata, args) {
    if (!groupMetadata) {
        await sock.sendMessage(jid, { text: '❌ Este comando solo funciona en grupos.' });
        return;
    }
    const participantes = groupMetadata.participants.map(p => p.id);

    let mensaje = args.join(' ');
    const primero = (args[0] || '').toLowerCase();
    if (['mayus', 'mayusculas', 'mayúsculas', 'upper', 'uppercase'].includes(primero)) {
        mensaje = args.slice(1).join(' ').toUpperCase();
    } else if (['minus', 'minusculas', 'minúsculas', 'lower', 'lowercase'].includes(primero)) {
        mensaje = args.slice(1).join(' ').toLowerCase();
    }
    if (!mensaje.trim()) mensaje = '📢 ¡Atención a todos!';

    // Truco: poner los @números en el campo de menciones SIN incluirlos en el texto
    // visible. WhatsApp/Baileys notifica a los JIDs en `mentions` aunque el texto
    // no contenga @número. Para asegurar disparo de notificación en todos los
    // clientes, anexamos los @números rodeados de caracteres invisibles
    // (separador U+2063) que no se renderizan pero sí se contabilizan.
    const cadena = participantes.map(p => `@${p.split('@')[0]}`).join('\u2063');
    const finalText = `${mensaje}\u2063${cadena}\u2063`;

    await sock.sendMessage(jid, {
        text: finalText,
        mentions: participantes
    });
}

// ── Helper: descargar buffer desde un message content ──────────────────────
async function descargarBuffer(mediaMsg, tipo) {
    const stream = await downloadContentFromMessage(mediaMsg, tipo);
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    return Buffer.concat(chunks);
}

// ── Convertir sticker / imagen de una vista / imagen citada a imagen/video ─
async function cmdStickerAImagen(sock, jid, msg) {
    const contextInfo = msg.message?.extendedTextMessage?.contextInfo;
    const quoted = contextInfo?.quotedMessage;

    if (!quoted) {
        await sock.sendMessage(jid, {
            text: '❌ Responde a un sticker, imagen o foto de una vista con *#toimg*.'
        });
        return;
    }

    // Desenvuelve viewOnce si aplica
    const viewOnce = quoted.viewOnceMessage || quoted.viewOnceMessageV2 || quoted.viewOnceMessageV2Extension;
    const msgContent = viewOnce?.message || quoted;

    const sticker = msgContent.stickerMessage;
    const imagen  = msgContent.imageMessage;
    const video   = msgContent.videoMessage;

    if (!sticker && !imagen && !video) {
        await sock.sendMessage(jid, {
            text: '❌ Responde a un sticker, imagen o foto de una vista con *#toimg*.'
        });
        return;
    }

    try {
        // Sticker animado → enviar como video/GIF
        if (sticker) {
            const esAnimado = sticker.isAnimated === true;
            const buffer = await descargarBuffer(sticker, 'sticker');
            if (!buffer || !buffer.length) throw new Error('buffer vacío');

            if (esAnimado) {
                // Sticker animado (webp animado) → video con gifPlayback
                await sock.sendMessage(jid, {
                    video: buffer,
                    caption: '🎬 Sticker animado convertido',
                    gifPlayback: true,
                    mimetype: 'video/mp4'
                }).catch(async () => {
                    // Fallback: enviar como imagen si video falla
                    await sock.sendMessage(jid, {
                        image: buffer,
                        caption: '🖼️ Sticker (frame estático)'
                    });
                });
            } else {
                await sock.sendMessage(jid, {
                    image: buffer,
                    caption: '🖼️ Sticker convertido a imagen'
                });
            }
            return;
        }

        let buffer;
        if (imagen) buffer = await descargarBuffer(imagen, 'image');
        else if (video) buffer = await descargarBuffer(video, 'video');

        if (!buffer || !buffer.length) throw new Error('buffer vacío');

        if (video) {
            await sock.sendMessage(jid, {
                video: buffer,
                caption: '🎬 Video extraído',
                gifPlayback: video.gifPlayback || false
            });
        } else {
            await sock.sendMessage(jid, {
                image: buffer,
                caption: '🖼️ ¡Aquí tienes la imagen!'
            });
        }
    } catch (err) {
        console.error('toimg error:', err.message);
        await sock.sendMessage(jid, {
            text: '❌ No pude convertir. Responde directamente al sticker o imagen e inténtalo de nuevo.'
        });
    }
}

async function cmdSuggest(sock, jid, senderJid, args) {
    const nombre = args.join(' ');
    if (!nombre) {
        await sock.sendMessage(jid, { text: '❌ Uso: *#suggest [texto]* o *#sug [texto]*\nEjemplo: #suggest agregar comando música' });
        return;
    }
    const logPath = path.join(__dirname, '../data/sugerencias.json');
    let log = [];
    try { if (fs.existsSync(logPath)) log = fs.readJsonSync(logPath); } catch {}
    log.push({ usuario: senderJid, texto: nombre, fecha: new Date().toISOString() });
    try { fs.writeJsonSync(logPath, log, { spaces: 2 }); } catch {}
    await sock.sendMessage(jid, {
        text: `✅ *Sugerencia registrada:* _${nombre}_\n\n¡Gracias por tu aporte! El owner la revisará pronto. 📋`
    });
}

async function cmdReport(sock, jid, senderJid, args) {
    const texto = args.join(' ');
    if (!texto) {
        await sock.sendMessage(jid, { text: '❌ Uso: *#report [descripción del problema]*' });
        return;
    }
    const logPath = path.join(__dirname, '../data/reportes.json');
    let log = [];
    try { if (fs.existsSync(logPath)) log = fs.readJsonSync(logPath); } catch {}
    log.push({ usuario: senderJid, texto, fecha: new Date().toISOString() });
    try { fs.writeJsonSync(logPath, log, { spaces: 2 }); } catch {}
    await sock.sendMessage(jid, {
        text: `🚨 *Reporte enviado:* _${texto}_\n\nGracias por reportar. El owner lo revisará lo antes posible.`
    });
}

async function cmdBots(sock, jid, groupMetadata) {
    if (!groupMetadata) {
        await sock.sendMessage(jid, { text: '❌ Este comando solo funciona en grupos.' });
        return;
    }
    const bots = groupMetadata.participants.filter(p =>
        p.id.endsWith('@s.whatsapp.net') && (p.id.includes('bot') || p.isBot)
    );
    await sock.sendMessage(jid, {
        text: `🤖 *Bots activos en el grupo:* ${bots.length > 0 ? bots.map(b => `@${b.id.split('@')[0]}`).join(', ') : 'No se detectaron bots'}\n👥 Total de miembros: ${groupMetadata.participants.length}`
    });
}

async function cmdInvite(sock, jid, groupMetadata) {
    if (!groupMetadata) {
        await sock.sendMessage(jid, { text: '❌ Este comando solo funciona en grupos.' });
        return;
    }
    try {
        const code = await sock.groupInviteCode(jid);
        await sock.sendMessage(jid, {
            text: `🔗 *Link de invitación del grupo:*\nhttps://chat.whatsapp.com/${code}\n\n_Comparte este link para invitar al bot o a otros usuarios._`
        });
    } catch {
        await sock.sendMessage(jid, { text: '❌ No pude obtener el link de invitación. Necesito ser administrador.' });
    }
}

// ── #testwelcome / #testgoodbye ──────────────────────────────────────────
// Envía el flujo REAL (texto + imagen si está configurada), no solo preview.
async function cmdTestWelcome(sock, jid, groupMetadata, senderJid, tipo) {
    if (!groupMetadata) {
        await sock.sendMessage(jid, { text: '❌ Este comando solo funciona en grupos.' });
        return;
    }
    const g = getGrupo(jid);
    const nombre = `@${senderJid.split('@')[0]}`;

    const obtenerMedia = (modo) => {
        const campo = modo === 'welcome' ? 'welcomeMedia' : 'goodbyeMedia';
        const legacy = modo === 'welcome' ? 'welcomeImagePath' : 'goodbyeImagePath';
        if (g[campo] && g[campo].path) return g[campo];
        if (g[legacy]) return { tipo: 'image', path: g[legacy] };
        return null;
    };

    const enviarPrueba = async (caption, media) => {
        if (media && media.path && fs.existsSync(media.path)) {
            try {
                const buf = fs.readFileSync(media.path);
                if (media.tipo === 'image') {
                    await sock.sendMessage(jid, { image: buf, caption, mentions: [senderJid] });
                } else if (media.tipo === 'gif') {
                    await sock.sendMessage(jid, { video: buf, caption, mentions: [senderJid], gifPlayback: true });
                } else {
                    await sock.sendMessage(jid, { video: buf, caption, mentions: [senderJid] });
                }
                return true;
            } catch {}
        }
        return false;
    };

    if (tipo === 'welcome') {
        const texto = (g.mensajeBienvenida || '¡Bienvenido/a @usuario al grupo!').replace('@usuario', nombre);
        const media = obtenerMedia('welcome');
        const ok = await enviarPrueba(`🧪 _(Test bienvenida)_\n\n${texto}`, media);
        if (!ok) {
            await sock.sendMessage(jid, {
                text: `🧪 _(Test bienvenida)_\n\n${texto}\n\n_💡 Usa *#setwelcomeimage* (imagen) o *#setmultimediawelcome* (gif/video, máx 1 min)._`,
                mentions: [senderJid]
            });
        }
    } else {
        const texto = (g.mensajeDespedida || 'Hasta luego @usuario 👋').replace('@usuario', nombre);
        const media = obtenerMedia('goodbye');
        const ok = await enviarPrueba(`🧪 _(Test despedida)_\n\n${texto}`, media);
        if (!ok) {
            await sock.sendMessage(jid, {
                text: `🧪 _(Test despedida)_\n\n${texto}\n\n_💡 Usa *#setgoodbyeimage* (imagen) o *#setmultimediagoodbye* (gif/video, máx 1 min)._`,
                mentions: [senderJid]
            });
        }
    }
}

async function cmdLeave(sock, jid, groupMetadata, senderJid) {
    if (!groupMetadata) {
        await sock.sendMessage(jid, { text: '❌ Este comando solo funciona en grupos.' });
        return;
    }
    // Cualquier miembro del grupo puede pedirle al bot que se vaya
    const esMiembro = (groupMetadata.participants || []).some(p => p.id === senderJid);
    if (!esMiembro) {
        await sock.sendMessage(jid, { text: '⛔ Solo miembros del grupo pueden usar este comando.' });
        return;
    }
    await sock.sendMessage(jid, {
        text: `👋 Hasta luego! Saliendo del grupo a petición de @${senderJid.split('@')[0]}.`,
        mentions: [senderJid]
    });
    try {
        await sock.groupLeave(jid);
    } catch (e) {
        console.error('Error al salir del grupo:', e.message);
    }
}

// ── #hd / #enhance / #remini — mejorar resolución de una imagen ──────────
// Usa sharp para upscale 2x + sharpen. Es local y gratis (sin API externa).
async function cmdHd(sock, jid, msg) {
    const quoted = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
    const imgMsg = msg.message?.imageMessage || quoted?.imageMessage
        || quoted?.viewOnceMessage?.message?.imageMessage
        || quoted?.viewOnceMessageV2?.message?.imageMessage;
    if (!imgMsg) {
        await sock.sendMessage(jid, { text: '❌ Envía o responde a una imagen con *#hd*\nAlias: *#enhance*, *#remini*' });
        return;
    }
    await sock.sendMessage(jid, { text: '⚙️ Mejorando imagen...' });
    try {
        const buffer = await descargarBuffer(imgMsg, 'image');
        const meta = await sharp(buffer).metadata();
        const w = meta.width || 512;
        const h = meta.height || 512;
        const factor = w < 1024 ? 2 : 1.5;
        const targetW = Math.min(Math.round(w * factor), 2048);
        const targetH = Math.min(Math.round(h * factor), 2048);

        const out = await sharp(buffer)
            .resize(targetW, targetH, { kernel: 'lanczos3', fit: 'fill' })
            .sharpen({ sigma: 1.2, m1: 1.5, m2: 0.7 })
            .modulate({ saturation: 1.1, brightness: 1.02 })
            .jpeg({ quality: 95 })
            .toBuffer();

        await sock.sendMessage(jid, {
            image: out,
            caption: `✅ *Imagen mejorada* (${w}×${h} → ${targetW}×${targetH})`
        });
    } catch (err) {
        console.error('cmdHd error:', err.message);
        await sock.sendMessage(jid, { text: `❌ No pude mejorar la imagen: ${err.message}` });
    }
}

// ── #gif — convertir video corto a GIF animado ────────────────────────────
// Acepta video directo o citado. Máx 30s. Escala ≤480px, 12fps, paleta optimizada.
async function cmdVideoAGif(sock, jid, msg) {
    const contextInfo = msg.message?.extendedTextMessage?.contextInfo;
    const quoted = contextInfo?.quotedMessage;

    // Detectar videoMessage en el propio mensaje o en el citado
    const vidMsg =
        msg.message?.videoMessage ||
        quoted?.videoMessage ||
        quoted?.viewOnceMessage?.message?.videoMessage ||
        quoted?.viewOnceMessageV2?.message?.videoMessage;

    if (!vidMsg) {
        await sock.sendMessage(jid, {
            text: '❌ Responde a un *video corto* (máx 30 seg) con *#gif*\nAlias: *#togif* · *#mp4togif* · *#videogif*'
        });
        return;
    }

    // Validar duración
    const duracion = vidMsg.seconds || vidMsg.duration || 0;
    if (duracion > 30) {
        await sock.sendMessage(jid, {
            text: `❌ El video es demasiado largo (*${duracion}s*). Solo acepto videos de hasta *30 segundos*.`
        });
        return;
    }

    await sock.sendMessage(jid, { text: '⚙️ _Convirtiendo video a GIF..._' });

    const tmpDir = os.tmpdir();
    const inputPath  = path.join(tmpDir, `gif_in_${Date.now()}.mp4`);
    const palettePath = path.join(tmpDir, `gif_pal_${Date.now()}.png`);
    const outputPath = path.join(tmpDir, `gif_out_${Date.now()}.gif`);

    try {
        // 1) Descargar buffer del video
        const buffer = await descargarBuffer(vidMsg, 'video');
        if (!buffer || !buffer.length) throw new Error('buffer vacío');
        await fs.writeFile(inputPath, buffer);

        // 2) Generar paleta de colores óptima (primer pase)
        await new Promise((resolve, reject) => {
            ffmpeg(inputPath)
                .outputOptions([
                    '-vf', 'scale=480:-2:flags=lanczos,palettegen=max_colors=256:stats_mode=diff',
                    '-frames:v', '1'
                ])
                .output(palettePath)
                .on('end', resolve)
                .on('error', reject)
                .run();
        });

        // 3) Convertir a GIF usando la paleta (segundo pase)
        await new Promise((resolve, reject) => {
            ffmpeg(inputPath)
                .input(palettePath)
                .complexFilter([
                    '[0:v]fps=12,scale=480:-2:flags=lanczos[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=5'
                ])
                .outputOptions(['-loop', '0'])
                .output(outputPath)
                .on('end', resolve)
                .on('error', reject)
                .run();
        });

        const gifBuffer = await fs.readFile(outputPath);
        const tamaño = (gifBuffer.length / 1024).toFixed(1);

        await sock.sendMessage(jid, {
            image: gifBuffer,
            caption: `🎞️ *GIF creado* · ${duracion > 0 ? `${duracion}s` : ''} · ${tamaño} KB\n_Usa *#gif* respondiendo a cualquier video corto_`,
            mimetype: 'image/gif'
        });

    } catch (err) {
        console.error('cmdVideoAGif error:', err.message);
        await sock.sendMessage(jid, {
            text: `❌ No pude convertir el video a GIF.\n_Error: ${err.message}_`
        });
    } finally {
        for (const f of [inputPath, palettePath, outputPath]) {
            try { await fs.remove(f); } catch {}
        }
    }
}

// ── #read / #readviewonce — revelar mensaje de vista única ───────────────
async function cmdRead(sock, jid, msg) {
    const quoted = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
    if (!quoted) {
        await sock.sendMessage(jid, { text: '❌ Responde al mensaje de *vista única* con *#read*' });
        return;
    }
    const vo = quoted.viewOnceMessage || quoted.viewOnceMessageV2 || quoted.viewOnceMessageV2Extension;
    const inner = vo?.message || quoted;
    const imgMsg = inner.imageMessage;
    const vidMsg = inner.videoMessage;
    const audMsg = inner.audioMessage;

    if (!imgMsg && !vidMsg && !audMsg) {
        await sock.sendMessage(jid, { text: '❌ El mensaje citado no es de vista única (imagen/video/audio).' });
        return;
    }
    try {
        if (imgMsg) {
            const buf = await descargarBuffer(imgMsg, 'image');
            await sock.sendMessage(jid, { image: buf, caption: imgMsg.caption || '👁️ Vista única revelada' });
        } else if (vidMsg) {
            const buf = await descargarBuffer(vidMsg, 'video');
            await sock.sendMessage(jid, { video: buf, caption: vidMsg.caption || '👁️ Vista única revelada' });
        } else if (audMsg) {
            const buf = await descargarBuffer(audMsg, 'audio');
            await sock.sendMessage(jid, { audio: buf, mimetype: 'audio/mp4', ptt: !!audMsg.ptt });
        }
    } catch (err) {
        await sock.sendMessage(jid, { text: `❌ No pude revelar el mensaje: ${err.message}` });
    }
}

module.exports = {
    cmdPing, cmdStatus, cmdEliminar, cmdFotoPerfil, cmdTagAll,
    cmdStickerAImagen, cmdSuggest, cmdReport, cmdBots, cmdInvite,
    cmdTestWelcome, cmdLeave, cmdHd, cmdRead, cmdVideoAGif
};
