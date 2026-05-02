const { getGrupo, guardarGrupo, getUsuario, guardarUsuario, cargarUsuarios, guardarUsuarios } = require('./database');
const { isOwner } = require('./owners');
const { parsearDuracion, formatearDuracion, agregarTempban, eliminarTempban, getBanActivo } = require('./tempban');
const { registrarAccion, getModlog, limpiarModlog, ICONOS } = require('./modlog');
const axios = require('axios');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const fs = require('fs-extra');
const path = require('path');

const IMG_DIR = path.join(__dirname, '../data/images');
fs.ensureDirSync(IMG_DIR);

function safeJidPart(jid) {
    return jid.replace(/[^a-zA-Z0-9]/g, '_');
}

function esAdmin(groupMetadata, jid) {
    if (!groupMetadata) return false;
    const participante = groupMetadata.participants.find(p => p.id === jid);
    return participante && (participante.admin === 'admin' || participante.admin === 'superadmin');
}

// Permite admin del grupo O owner del bot
function esAdminOOwner(groupMetadata, jid) {
    return isOwner(jid) || esAdmin(groupMetadata, jid);
}

// Detecta tipo de media (image/video/gif) desde un mensaje o quoted
function detectarMedia(msg) {
    const quoted = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
    if (msg.message?.imageMessage) return { tipo: 'image', mediaMsg: msg.message.imageMessage };
    if (quoted?.imageMessage) return { tipo: 'image', mediaMsg: quoted.imageMessage };
    if (msg.message?.videoMessage) {
        const m = msg.message.videoMessage;
        return { tipo: m.gifPlayback ? 'gif' : 'video', mediaMsg: m };
    }
    if (quoted?.videoMessage) {
        const m = quoted.videoMessage;
        return { tipo: m.gifPlayback ? 'gif' : 'video', mediaMsg: m };
    }
    return { tipo: null, mediaMsg: null };
}

async function descargarMedia(mediaMsg, tipo) {
    const tipoBaileys = tipo === 'image' ? 'image' : 'video';
    const stream = await downloadContentFromMessage(mediaMsg, tipoBaileys);
    let buffer = Buffer.from([]);
    for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);
    return buffer;
}

function esBotAdmin(groupMetadata, botJid) {
    if (!groupMetadata) return false;
    const bot = groupMetadata.participants.find(p => p.id === botJid);
    return bot && (bot.admin === 'admin' || bot.admin === 'superadmin');
}

async function cmdKick(sock, jid, groupMetadata, senderJid, mencionados) {
    if (!esAdmin(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo los administradores pueden usar este comando.' });
        return;
    }
    if (!mencionados || mencionados.length === 0) {
        await sock.sendMessage(jid, { text: '❌ Uso: #kick @usuario' });
        return;
    }
    const objetivo = mencionados[0];
    try {
        await sock.groupParticipantsUpdate(jid, [objetivo], 'remove');
        registrarAccion(jid, senderJid, 'kick', objetivo);
        await sock.sendMessage(jid, {
            text: `🚫 @${objetivo.split('@')[0]} fue expulsado del grupo.`,
            mentions: [objetivo]
        });
    } catch {
        await sock.sendMessage(jid, { text: '❌ No pude expulsar al usuario. Verifica mis permisos.' });
    }
}

async function cmdPromote(sock, jid, groupMetadata, senderJid, mencionados) {
    if (!esAdmin(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo los administradores pueden usar este comando.' });
        return;
    }
    if (!mencionados || mencionados.length === 0) {
        await sock.sendMessage(jid, { text: '❌ Uso: #promote @usuario' });
        return;
    }
    const objetivo = mencionados[0];
    try {
        await sock.groupParticipantsUpdate(jid, [objetivo], 'promote');
        await sock.sendMessage(jid, {
            text: `⬆️ @${objetivo.split('@')[0]} ahora es *administrador* del grupo. 👑`,
            mentions: [objetivo]
        });
        const g = getGrupo(jid);
        if (g.alertas) {
            await sock.sendMessage(jid, {
                text: `🔔 *Alerta:* @${objetivo.split('@')[0]} fue promovido a administrador.`,
                mentions: [objetivo]
            });
        }
    } catch {
        await sock.sendMessage(jid, { text: '❌ No pude promover al usuario. Verifica mis permisos.' });
    }
}

async function cmdDemote(sock, jid, groupMetadata, senderJid, mencionados) {
    if (!esAdmin(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo los administradores pueden usar este comando.' });
        return;
    }
    if (!mencionados || mencionados.length === 0) {
        await sock.sendMessage(jid, { text: '❌ Uso: #demote @usuario' });
        return;
    }
    const objetivo = mencionados[0];
    try {
        await sock.groupParticipantsUpdate(jid, [objetivo], 'demote');
        await sock.sendMessage(jid, {
            text: `⬇️ @${objetivo.split('@')[0]} ya no es administrador del grupo.`,
            mentions: [objetivo]
        });
        const g = getGrupo(jid);
        if (g.alertas) {
            await sock.sendMessage(jid, {
                text: `🔔 *Alerta:* @${objetivo.split('@')[0]} fue removido de administrador.`,
                mentions: [objetivo]
            });
        }
    } catch {
        await sock.sendMessage(jid, { text: '❌ No pude degradar al usuario. Verifica mis permisos.' });
    }
}

async function cmdAntilink(sock, jid, groupMetadata, senderJid, args) {
    if (!esAdmin(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo los administradores pueden usar este comando.' });
        return;
    }
    const opcion = args[0];
    if (!opcion || !['enable', 'disable', 'on', 'off'].includes(opcion)) {
        await sock.sendMessage(jid, { text: '❌ Uso: #antilink enable | disable' });
        return;
    }
    const g = getGrupo(jid);
    g.antilink = opcion === 'enable' || opcion === 'on';
    guardarGrupo(jid, g);
    await sock.sendMessage(jid, { text: `🔗 Antilink *${opcion === 'enable' || opcion === 'on' ? 'activado ✅' : 'desactivado ❌'}*` });
}

async function verificarAntilink(sock, jid, msg, groupMetadata, senderJid) {
    const g = getGrupo(jid);
    if (!g.antilink) return;
    if (esAdmin(groupMetadata, senderJid)) return;
    const texto = (
        msg.message?.conversation ||
        msg.message?.extendedTextMessage?.text ||
        msg.message?.imageMessage?.caption ||
        msg.message?.videoMessage?.caption || ''
    );
    const tieneLink = /https?:\/\/|wa\.me\/|chat\.whatsapp\.com\//i.test(texto);
    if (!tieneLink) return;
    try {
        await sock.sendMessage(jid, {
            text: `⚠️ @${senderJid.split('@')[0]} los enlaces no están permitidos en este grupo.`,
            mentions: [senderJid]
        });
        await sock.groupParticipantsUpdate(jid, [senderJid], 'remove');
    } catch {}
}

async function cmdSetwelcome(sock, jid, groupMetadata, senderJid, args) {
    if (!esAdminOOwner(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo administradores u owner del bot pueden usar este comando.' });
        return;
    }
    const texto = args.join(' ');
    if (!texto) {
        await sock.sendMessage(jid, { text: '❌ Uso: #setwelcome [texto]\nUsa @usuario para mencionar al nuevo miembro.' });
        return;
    }
    const g = getGrupo(jid);
    g.mensajeBienvenida = texto;
    guardarGrupo(jid, g);
    await sock.sendMessage(jid, { text: `✅ Mensaje de bienvenida establecido:\n\n_${texto}_` });
}

async function cmdSetgoodbye(sock, jid, groupMetadata, senderJid, args) {
    if (!esAdminOOwner(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo administradores u owner del bot pueden usar este comando.' });
        return;
    }
    const texto = args.join(' ');
    if (!texto) {
        await sock.sendMessage(jid, { text: '❌ Uso: #setgoodbye [texto]' });
        return;
    }
    const g = getGrupo(jid);
    g.mensajeDespedida = texto;
    guardarGrupo(jid, g);
    await sock.sendMessage(jid, { text: `✅ Mensaje de despedida establecido:\n\n_${texto}_` });
}

// ── Helper interno: guardar media de bienvenida o despedida ───────────────────
async function guardarMediaBG(sock, jid, groupMetadata, senderJid, msg, modo, soloImagen) {
    if (!esAdminOOwner(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo administradores u owner del bot pueden usar este comando.' });
        return;
    }
    const { tipo, mediaMsg } = detectarMedia(msg);
    if (!mediaMsg) {
        const ejemplo = soloImagen
            ? `❌ Envía o responde una *imagen* con *#set${modo}image*`
            : `❌ Envía o responde *imagen / gif / video (máx 1 min)* con *#setmultimedia${modo}*`;
        await sock.sendMessage(jid, { text: `${ejemplo}\n\nEsa media se enviará cuando alguien ${modo === 'welcome' ? 'entre' : 'salga'} del grupo.` });
        return;
    }
    if (soloImagen && tipo !== 'image') {
        await sock.sendMessage(jid, { text: '❌ Este comando solo acepta *imágenes*. Para video/gif usa *#setmultimedia' + modo + '*.' });
        return;
    }
    if (tipo === 'video' || tipo === 'gif') {
        const segs = Number(mediaMsg.seconds || 0);
        if (segs && segs > 60) {
            await sock.sendMessage(jid, { text: `❌ El video dura *${segs}s*. El máximo permitido es *60 segundos*.` });
            return;
        }
    }
    try {
        const buffer = await descargarMedia(mediaMsg, tipo);
        const ext = tipo === 'image' ? 'jpg' : (tipo === 'gif' ? 'mp4' : 'mp4');
        const filename = `${modo}_${safeJidPart(jid)}.${ext}`;
        const filepath = path.join(IMG_DIR, filename);
        fs.writeFileSync(filepath, buffer);
        const g = getGrupo(jid);
        const campo = modo === 'welcome' ? 'welcomeMedia' : 'goodbyeMedia';
        const campoLegacy = modo === 'welcome' ? 'welcomeImagePath' : 'goodbyeImagePath';
        g[campo] = { tipo, path: filepath };
        // Mantener legacy field solo cuando es imagen
        g[campoLegacy] = tipo === 'image' ? filepath : null;
        guardarGrupo(jid, g);
        const accion = modo === 'welcome' ? 'entre' : 'salga';
        const tipoTxt = tipo === 'image' ? 'imagen' : (tipo === 'gif' ? 'GIF' : 'video');
        await sock.sendMessage(jid, { text: `✅ *${tipoTxt} de ${modo === 'welcome' ? 'bienvenida' : 'despedida'} guardado.*\nSe enviará cuando alguien ${accion} al grupo.\n\n_Usa *#del${modo}image* para quitarlo._` });
    } catch (err) {
        await sock.sendMessage(jid, { text: `❌ No pude guardar la media: ${err.message}` });
    }
}

// ── Imagen / multimedia de bienvenida ────────────────────────────────────────
async function cmdSetWelcomeImage(sock, jid, groupMetadata, senderJid, msg) {
    return guardarMediaBG(sock, jid, groupMetadata, senderJid, msg, 'welcome', true);
}
async function cmdSetMultimediaWelcome(sock, jid, groupMetadata, senderJid, msg) {
    return guardarMediaBG(sock, jid, groupMetadata, senderJid, msg, 'welcome', false);
}

async function cmdDelWelcomeImage(sock, jid, groupMetadata, senderJid) {
    if (!esAdminOOwner(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo administradores u owner del bot pueden usar este comando.' });
        return;
    }
    const g = getGrupo(jid);
    const media = g.welcomeMedia || (g.welcomeImagePath ? { tipo: 'image', path: g.welcomeImagePath } : null);
    if (!media) {
        await sock.sendMessage(jid, { text: '❌ No hay media de bienvenida configurada.' });
        return;
    }
    try { fs.removeSync(media.path); } catch {}
    g.welcomeMedia = null;
    g.welcomeImagePath = null;
    guardarGrupo(jid, g);
    await sock.sendMessage(jid, { text: '✅ Media de bienvenida eliminada.' });
}

async function cmdSetGoodbyeImage(sock, jid, groupMetadata, senderJid, msg) {
    return guardarMediaBG(sock, jid, groupMetadata, senderJid, msg, 'goodbye', true);
}
async function cmdSetMultimediaGoodbye(sock, jid, groupMetadata, senderJid, msg) {
    return guardarMediaBG(sock, jid, groupMetadata, senderJid, msg, 'goodbye', false);
}

async function cmdDelGoodbyeImage(sock, jid, groupMetadata, senderJid) {
    if (!esAdminOOwner(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo administradores u owner del bot pueden usar este comando.' });
        return;
    }
    const g = getGrupo(jid);
    const media = g.goodbyeMedia || (g.goodbyeImagePath ? { tipo: 'image', path: g.goodbyeImagePath } : null);
    if (!media) {
        await sock.sendMessage(jid, { text: '❌ No hay media de despedida configurada.' });
        return;
    }
    try { fs.removeSync(media.path); } catch {}
    g.goodbyeMedia = null;
    g.goodbyeImagePath = null;
    guardarGrupo(jid, g);
    await sock.sendMessage(jid, { text: '✅ Media de despedida eliminada.' });
}

// ── Limpieza de usuarios ──────────────────────────────────────────────────────
async function cmdLimpiarUsuarios(sock, jid, groupMetadata, senderJid) {
    if (!esAdmin(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo los administradores pueden usar este comando.' });
        return;
    }
    if (!groupMetadata) {
        await sock.sendMessage(jid, { text: '❌ Este comando solo funciona en grupos.' });
        return;
    }
    const miembrosJids = new Set(groupMetadata.participants.map(p => p.id));
    const db = cargarUsuarios();
    let eliminados = 0;
    for (const uid of Object.keys(db)) {
        if (uid.endsWith('@s.whatsapp.net') && !miembrosJids.has(uid)) {
            delete db[uid];
            eliminados++;
        }
    }
    guardarUsuarios(db);
    await sock.sendMessage(jid, {
        text: `🧹 *Limpieza completada*\n\n✅ Se eliminaron *${eliminados}* usuario(s) que ya no están en el grupo de la base de datos.\n👥 Miembros activos conservados: *${miembrosJids.size}*`
    });
}

// ── Resto de comandos admin ──────────────────────────────────────────────────
async function cmdWelcome(sock, jid, groupMetadata, senderJid, args) {
    if (!esAdminOOwner(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo administradores u owner del bot pueden usar este comando.' });
        return;
    }
    const opcion = args[0];
    if (!opcion || !['enable', 'disable', 'on', 'off'].includes(opcion)) {
        await sock.sendMessage(jid, { text: '❌ Uso: #welcome enable | disable' });
        return;
    }
    const g = getGrupo(jid);
    g.bienvenida = opcion === 'enable' || opcion === 'on';
    guardarGrupo(jid, g);
    await sock.sendMessage(jid, { text: `✅ Bienvenida *${opcion === 'enable' || opcion === 'on' ? 'activada ✅' : 'desactivada ❌'}*` });
}

async function cmdGoodbye(sock, jid, groupMetadata, senderJid, args) {
    if (!esAdminOOwner(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo administradores u owner del bot pueden usar este comando.' });
        return;
    }
    const opcion = args[0];
    if (!opcion || !['enable', 'disable', 'on', 'off'].includes(opcion)) {
        await sock.sendMessage(jid, { text: '❌ Uso: #goodbye enable | disable' });
        return;
    }
    const g = getGrupo(jid);
    g.despedida = opcion === 'enable' || opcion === 'on';
    guardarGrupo(jid, g);
    await sock.sendMessage(jid, { text: `✅ Despedida *${opcion === 'enable' || opcion === 'on' ? 'activada ✅' : 'desactivada ❌'}*` });
}

async function cmdOnlyadmin(sock, jid, groupMetadata, senderJid, args) {
    if (!esAdmin(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo los administradores pueden usar este comando.' });
        return;
    }
    const opcion = args[0];
    if (!opcion || !['enable', 'disable', 'on', 'off'].includes(opcion)) {
        await sock.sendMessage(jid, { text: '❌ Uso: #onlyadmin enable | disable' });
        return;
    }
    const g = getGrupo(jid);
    g.soloAdmin = opcion === 'enable' || opcion === 'on';
    guardarGrupo(jid, g);
    await sock.sendMessage(jid, { text: `✅ Modo solo admins *${opcion === 'enable' || opcion === 'on' ? 'activado ✅' : 'desactivado ❌'}*` });
}

async function cmdOpen(sock, jid, groupMetadata, senderJid) {
    if (!esAdmin(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo los administradores pueden usar este comando.' });
        return;
    }
    try {
        await sock.groupSettingUpdate(jid, 'not_announcement');
        await sock.sendMessage(jid, { text: '🔓 Grupo *abierto*. Todos pueden enviar mensajes.' });
    } catch {
        await sock.sendMessage(jid, { text: '❌ No pude abrir el grupo. Asegúrate de que soy administrador.' });
    }
}

async function cmdClose(sock, jid, groupMetadata, senderJid) {
    if (!esAdmin(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo los administradores pueden usar este comando.' });
        return;
    }
    try {
        await sock.groupSettingUpdate(jid, 'announcement');
        await sock.sendMessage(jid, { text: '🔒 Grupo *cerrado*. Solo los administradores pueden enviar mensajes.' });
    } catch {
        await sock.sendMessage(jid, { text: '❌ No pude cerrar el grupo. Asegúrate de que soy administrador.' });
    }
}

async function cmdWarn(sock, jid, groupMetadata, senderJid, mencionados, args) {
    if (!esAdminOOwner(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo los administradores pueden usar este comando.' });
        return;
    }
    if (!mencionados || mencionados.length === 0) {
        await sock.sendMessage(jid, { text: '❌ Uso: #warn @usuario [razón]' });
        return;
    }
    const objetivo = mencionados[0];
    const razon = args.filter(a => !a.startsWith('@')).join(' ') || 'Sin razón especificada';
    const g = getGrupo(jid);
    if (!g.warns) g.warns = {};
    g.warns[objetivo] = (g.warns[objetivo] || 0) + 1;
    guardarGrupo(jid, g);
    const limite = g.limiteAdvertencias || 3;
    registrarAccion(jid, senderJid, 'warn', objetivo, razon);
    await sock.sendMessage(jid, {
        text: `⚠️ *Advertencia* para @${objetivo.split('@')[0]}\n📝 Razón: ${razon}\n🔢 Advertencias: *${g.warns[objetivo]}/${limite}*`,
        mentions: [objetivo]
    });
    if (g.warns[objetivo] >= limite) {
        try {
            await sock.groupParticipantsUpdate(jid, [objetivo], 'remove');
            registrarAccion(jid, 'BOT', 'kick', objetivo, `Límite de warns (${limite}) alcanzado`);
            await sock.sendMessage(jid, {
                text: `🚫 @${objetivo.split('@')[0]} fue expulsado por alcanzar el límite de advertencias (${limite}).`,
                mentions: [objetivo]
            });
            g.warns[objetivo] = 0;
            guardarGrupo(jid, g);
        } catch {
            await sock.sendMessage(jid, { text: '❌ No pude expulsar al usuario. Verifica mis permisos de administrador.' });
        }
    }
}

async function cmdDelwarn(sock, jid, groupMetadata, senderJid, mencionados) {
    if (!esAdminOOwner(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo los administradores pueden usar este comando.' });
        return;
    }
    if (!mencionados || mencionados.length === 0) {
        await sock.sendMessage(jid, { text: '❌ Uso: #delwarn @usuario' });
        return;
    }
    const objetivo = mencionados[0];
    const g = getGrupo(jid);
    if (!g.warns) g.warns = {};
    if (!g.warns[objetivo] || g.warns[objetivo] === 0) {
        await sock.sendMessage(jid, { text: `ℹ️ @${objetivo.split('@')[0]} no tiene advertencias en este grupo.`, mentions: [objetivo] });
        return;
    }
    g.warns[objetivo] = Math.max(0, g.warns[objetivo] - 1);
    guardarGrupo(jid, g);
    registrarAccion(jid, senderJid, 'delwarn', objetivo);
    await sock.sendMessage(jid, {
        text: `✅ Se eliminó una advertencia de @${objetivo.split('@')[0]}\n🔢 Advertencias: *${g.warns[objetivo]}/${g.limiteAdvertencias || 3}*`,
        mentions: [objetivo]
    });
}

async function cmdWarns(sock, jid, groupMetadata, senderJid, mencionados) {
    if (!esAdminOOwner(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo los administradores pueden usar este comando.' });
        return;
    }
    const objetivo = mencionados && mencionados.length > 0 ? mencionados[0] : senderJid;
    const g = getGrupo(jid);
    const total = (g.warns && g.warns[objetivo]) || 0;
    await sock.sendMessage(jid, {
        text: `⚠️ *Advertencias de @${objetivo.split('@')[0]}* en este grupo\n🔢 Total: *${total}/${g.limiteAdvertencias || 3}*`,
        mentions: [objetivo]
    });
}

async function cmdResetwarns(sock, jid, groupMetadata, senderJid, mencionados) {
    if (!esAdminOOwner(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo los administradores pueden usar este comando.' });
        return;
    }
    if (!mencionados || mencionados.length === 0) {
        await sock.sendMessage(jid, { text: '❌ Uso: #resetwarns @usuario' });
        return;
    }
    const objetivo = mencionados[0];
    const g = getGrupo(jid);
    if (!g.warns) g.warns = {};
    g.warns[objetivo] = 0;
    guardarGrupo(jid, g);
    registrarAccion(jid, senderJid, 'resetwarns', objetivo);
    await sock.sendMessage(jid, {
        text: `✅ Advertencias de @${objetivo.split('@')[0]} reiniciadas a *0/${g.limiteAdvertencias || 3}* en este grupo.`,
        mentions: [objetivo]
    });
}

async function cmdTempban(sock, jid, groupMetadata, senderJid, mencionados, args) {
    if (!esAdminOOwner(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo los administradores pueden usar este comando.' });
        return;
    }
    if (!mencionados || mencionados.length === 0) {
        await sock.sendMessage(jid, { text: '❌ Uso: *#tempban @usuario <tiempo>*\nEjemplos: _#tempban @u 1h_ / _#tempban @u 30m_ / _#tempban @u 2d_' });
        return;
    }
    const objetivo = mencionados[0];
    const tiempoStr = args.filter(a => !a.startsWith('@')).join('');
    const duracionMs = parsearDuracion(tiempoStr);
    if (!duracionMs) {
        await sock.sendMessage(jid, { text: '❌ Duración inválida. Usa: *30m*, *1h*, *2d*, *1h30m*, etc.' });
        return;
    }
    if (duracionMs > 30 * 24 * 60 * 60 * 1000) {
        await sock.sendMessage(jid, { text: '❌ El tiempo máximo de tempban es *30 días*.' });
        return;
    }
    const banActivo = getBanActivo(jid, objetivo);
    if (banActivo) {
        const restante = formatearDuracion(banActivo.expiry - Date.now());
        await sock.sendMessage(jid, {
            text: `ℹ️ @${objetivo.split('@')[0]} ya tiene un tempban activo.\n⏳ Tiempo restante: *${restante}*\nUsa *#untempban @usuario* para cancelarlo.`,
            mentions: [objetivo]
        });
        return;
    }
    try {
        await sock.groupParticipantsUpdate(jid, [objetivo], 'remove');
    } catch {
        await sock.sendMessage(jid, { text: '❌ No pude expulsar al usuario. Verifica mis permisos de administrador.' });
        return;
    }
    agregarTempban(jid, objetivo, duracionMs);
    registrarAccion(jid, senderJid, 'tempban', objetivo, formatearDuracion(duracionMs));
    const durTexto = formatearDuracion(duracionMs);
    const expiry   = new Date(Date.now() + duracionMs);
    const hora     = expiry.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
    const fecha    = expiry.toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit' });
    await sock.sendMessage(jid, {
        text: `🔨 *@${objetivo.split('@')[0]}* fue baneado temporalmente por *${durTexto}*.\n📅 Reingreso automático: *${fecha} a las ${hora}*\n\n_Usa *#untempban @usuario* para cancelarlo antes._`,
        mentions: [objetivo]
    });
}

async function cmdTempbans(sock, jid, groupMetadata, senderJid) {
    if (!esAdminOOwner(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo los administradores pueden usar este comando.' });
        return;
    }
    const { cargarTempbans } = require('./tempban');
    const ahora   = Date.now();
    const activos = cargarTempbans().filter(b => b.groupJid === jid && b.expiry > ahora);
    if (!activos.length) {
        await sock.sendMessage(jid, { text: '✅ No hay tempbans activos en este grupo.' });
        return;
    }
    activos.sort((a, b) => a.expiry - b.expiry);
    const SEP = '─'.repeat(28);
    let texto = `╔══════════════════════════╗\n║   🔨  TEMPBANS ACTIVOS   ║\n╚══════════════════════════╝\n\n`;
    texto += `📋 Grupo: *${groupMetadata?.subject || jid}*\n${SEP}\n`;
    const menciones = [];
    activos.forEach((ban, i) => {
        const restante = formatearDuracion(ban.expiry - ahora);
        const expiry   = new Date(ban.expiry);
        const hora     = expiry.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
        const fecha    = expiry.toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit' });
        texto += `*${i + 1}.* @${ban.userJid.split('@')[0]}\n⏳ Restante: *${restante}*\n📅 Vence: *${fecha} ${hora}*\n${SEP}\n`;
        menciones.push(ban.userJid);
    });
    texto += `_Total: *${activos.length}* ban(s) activo(s)_\n_Usa *#untempban @usuario* para cancelar uno._`;
    await sock.sendMessage(jid, { text: texto, mentions: menciones });
}

async function cmdUntempban(sock, jid, groupMetadata, senderJid, mencionados) {
    if (!esAdminOOwner(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo los administradores pueden usar este comando.' });
        return;
    }
    if (!mencionados || mencionados.length === 0) {
        await sock.sendMessage(jid, { text: '❌ Uso: *#untempban @usuario*' });
        return;
    }
    const objetivo = mencionados[0];
    const ban = getBanActivo(jid, objetivo);
    if (!ban) {
        await sock.sendMessage(jid, { text: `ℹ️ @${objetivo.split('@')[0]} no tiene un tempban activo.`, mentions: [objetivo] });
        return;
    }
    eliminarTempban(jid, objetivo);
    registrarAccion(jid, senderJid, 'untempban', objetivo);
    try {
        await sock.groupParticipantsUpdate(jid, [objetivo], 'add');
        await sock.sendMessage(jid, {
            text: `✅ Tempban de *@${objetivo.split('@')[0]}* cancelado. Fue reincorporado al grupo.`,
            mentions: [objetivo]
        });
    } catch {
        await sock.sendMessage(jid, {
            text: `✅ Tempban de *@${objetivo.split('@')[0]}* cancelado.\n_No pude reincorporarlo automáticamente — deberá ser añadido manualmente._`,
            mentions: [objetivo]
        });
    }
}

async function cmdMuteBot(sock, jid, groupMetadata, senderJid, mencionados) {
    if (!esAdminOOwner(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo los administradores pueden usar este comando.' });
        return;
    }
    if (!mencionados || mencionados.length === 0) {
        await sock.sendMessage(jid, { text: '❌ Uso: *#mutebot @usuario*\nEl bot ignorará todos sus comandos en este grupo.' });
        return;
    }
    const objetivo = mencionados[0];
    const g = getGrupo(jid);
    if (!g.mutedUsers) g.mutedUsers = [];
    if (g.mutedUsers.includes(objetivo)) {
        await sock.sendMessage(jid, { text: `ℹ️ @${objetivo.split('@')[0]} ya está silenciado para el bot.`, mentions: [objetivo] });
        return;
    }
    g.mutedUsers.push(objetivo);
    guardarGrupo(jid, g);
    registrarAccion(jid, senderJid, 'mutebot', objetivo);
    await sock.sendMessage(jid, {
        text: `🔇 *@${objetivo.split('@')[0]}* ha sido silenciado.\nEl bot ignorará sus comandos y no le dará XP en este grupo.\nUsa *#unmutebot @usuario* para revertirlo.`,
        mentions: [objetivo]
    });
}

async function cmdUnmuteBot(sock, jid, groupMetadata, senderJid, mencionados) {
    if (!esAdminOOwner(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo los administradores pueden usar este comando.' });
        return;
    }
    if (!mencionados || mencionados.length === 0) {
        await sock.sendMessage(jid, { text: '❌ Uso: *#unmutebot @usuario*' });
        return;
    }
    const objetivo = mencionados[0];
    const g = getGrupo(jid);
    if (!g.mutedUsers || !g.mutedUsers.includes(objetivo)) {
        await sock.sendMessage(jid, { text: `ℹ️ @${objetivo.split('@')[0]} no estaba silenciado.`, mentions: [objetivo] });
        return;
    }
    g.mutedUsers = g.mutedUsers.filter(u => u !== objetivo);
    guardarGrupo(jid, g);
    registrarAccion(jid, senderJid, 'unmutebot', objetivo);
    await sock.sendMessage(jid, {
        text: `🔊 *@${objetivo.split('@')[0]}* ya puede usar el bot de nuevo en este grupo.`,
        mentions: [objetivo]
    });
}

async function cmdMutedList(sock, jid, groupMetadata, senderJid) {
    if (!esAdminOOwner(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo los administradores pueden usar este comando.' });
        return;
    }
    const g = getGrupo(jid);
    const lista = g.mutedUsers || [];
    if (!lista.length) {
        await sock.sendMessage(jid, { text: '✅ No hay usuarios silenciados en este grupo.' });
        return;
    }
    let texto = `╔══════════════════════════╗\n║  🔇  USUARIOS SILENCIADOS  ║\n╚══════════════════════════╝\n\n`;
    lista.forEach((ujid, i) => {
        texto += `*${i + 1}.* @${ujid.split('@')[0]}\n`;
    });
    texto += `\n_Usa *#unmutebot @usuario* para revertirlo._`;
    await sock.sendMessage(jid, { text: texto, mentions: lista });
}

async function cmdModlog(sock, jid, groupMetadata, senderJid, args) {
    if (!esAdminOOwner(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo los administradores pueden usar este comando.' });
        return;
    }
    const limite = Math.min(parseInt(args[0]) || 15, 50);
    const entradas = getModlog(jid, limite);
    if (!entradas.length) {
        await sock.sendMessage(jid, { text: '📋 No hay acciones de moderación registradas en este grupo todavía.' });
        return;
    }
    const SEP = '─'.repeat(28);
    let texto = `╔══════════════════════════╗\n║   📋  LOG DE MODERACIÓN  ║\n╚══════════════════════════╝\n\n`;
    texto += `📌 Grupo: *${groupMetadata?.subject || jid}*\n🔢 Mostrando: *${entradas.length}* entradas\n${SEP}\n`;
    const menciones = [];
    entradas.forEach((e, i) => {
        const fecha  = new Date(e.ts).toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit' });
        const hora   = new Date(e.ts).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
        const admin  = e.adminJid === 'BOT' ? '🤖 BOT' : `@${e.adminJid.split('@')[0]}`;
        const target = `@${e.objetivoJid.split('@')[0]}`;
        const accion = ICONOS[e.accion] || e.accion;
        const extra  = e.extra ? ` — _${e.extra}_` : '';
        texto += `*${i + 1}.* ${accion}${extra}\n👤 ${target}  ·  🛡️ ${admin}\n🕐 ${fecha} ${hora}\n${SEP}\n`;
        if (e.adminJid !== 'BOT') menciones.push(e.adminJid);
        menciones.push(e.objetivoJid);
    });
    texto += `_Usa *#modlog [n]* para ver más. Máx 50._`;
    await sock.sendMessage(jid, { text: texto, mentions: [...new Set(menciones)] });
}

async function cmdClearmodlog(sock, jid, groupMetadata, senderJid) {
    if (!esAdminOOwner(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo los administradores pueden usar este comando.' });
        return;
    }
    limpiarModlog(jid);
    await sock.sendMessage(jid, { text: '🗑️ Historial de moderación limpiado correctamente.' });
}

async function cmdWarnsList(sock, jid, groupMetadata, senderJid) {
    if (!esAdminOOwner(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo los administradores pueden usar este comando.' });
        return;
    }
    const g = getGrupo(jid);
    const warns = g.warns || {};
    const limite = g.limiteAdvertencias || 3;
    const activos = Object.entries(warns).filter(([, v]) => v > 0);
    if (!activos.length) {
        await sock.sendMessage(jid, { text: '✅ Ningún usuario tiene advertencias activas en este grupo.' });
        return;
    }
    activos.sort((a, b) => b[1] - a[1]);
    const SEP = '─'.repeat(28);
    let texto = `╔════════════════════════════╗\n║  ⚠️  ADVERTENCIAS ACTIVAS  ║\n╚════════════════════════════╝\n\n`;
    texto += `📋 Grupo: *${groupMetadata?.subject || jid}*\n🔢 Límite: *${limite}*\n\n${SEP}\n`;
    const menciones = [];
    activos.forEach(([ujid, total], i) => {
        const num = ujid.split('@')[0];
        const barras = '🟥'.repeat(total) + '⬜'.repeat(Math.max(0, limite - total));
        texto += `*${i + 1}.* @${num}\n${barras} *${total}/${limite}*\n`;
        menciones.push(ujid);
    });
    texto += `${SEP}\n_Total: *${activos.length}* usuario(s) con warns_`;
    await sock.sendMessage(jid, { text: texto, mentions: menciones });
}

async function cmdSetwarnlimit(sock, jid, groupMetadata, senderJid, args) {
    if (!esAdminOOwner(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo los administradores pueden usar este comando.' });
        return;
    }
    const num = parseInt(args[0]);
    if (isNaN(num) || num < 1) {
        await sock.sendMessage(jid, { text: '❌ Uso: #setwarnlimit <número>' });
        return;
    }
    const g = getGrupo(jid);
    g.limiteAdvertencias = num;
    guardarGrupo(jid, g);
    await sock.sendMessage(jid, { text: `✅ Límite de advertencias establecido en *${num}* para este grupo.` });
}

async function cmdTopmensajes(sock, jid) {
    const db = cargarUsuarios();
    const usuarios = Object.entries(db)
        .map(([jid, u]) => ({ jid, mensajes: u.mensajes || 0 }))
        .sort((a, b) => b.mensajes - a.mensajes)
        .slice(0, 10);
    let texto = '╔══════════════════╗\n║  💬 TOP MENSAJES   ║\n╚══════════════════╝\n\n';
    const medallas = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];
    for (let i = 0; i < usuarios.length; i++) {
        const u = usuarios[i];
        texto += `${medallas[i]} @${u.jid.split('@')[0]} — *${u.mensajes} mensajes*\n`;
    }
    const mentions = usuarios.map(u => u.jid);
    await sock.sendMessage(jid, { text: texto, mentions });
}

async function cmdAlerts(sock, jid, groupMetadata, senderJid, args) {
    if (!esAdmin(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo los administradores pueden usar este comando.' });
        return;
    }
    const opcion = args[0];
    if (!opcion || !['enable', 'disable', 'on', 'off'].includes(opcion)) {
        await sock.sendMessage(jid, { text: '❌ Uso: #alerts enable | disable' });
        return;
    }
    const g = getGrupo(jid);
    g.alertas = opcion === 'enable' || opcion === 'on';
    guardarGrupo(jid, g);
    await sock.sendMessage(jid, { text: `🔔 Alertas de promote/demote *${g.alertas ? 'activadas ✅' : 'desactivadas ❌'}*` });
}

async function cmdToggleEconomy(sock, jid, groupMetadata, senderJid, args) {
    if (!esAdmin(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo los administradores pueden usar este comando.' });
        return;
    }
    const opcion = args[0];
    if (!opcion || !['enable', 'disable', 'on', 'off'].includes(opcion)) {
        await sock.sendMessage(jid, { text: '❌ Uso: #economy enable | disable' });
        return;
    }
    const g = getGrupo(jid);
    g.economyOn = opcion === 'enable' || opcion === 'on';
    guardarGrupo(jid, g);
    await sock.sendMessage(jid, { text: `💰 Economía *${g.economyOn ? 'activada ✅' : 'desactivada ❌'}*` });
}

async function cmdToggleGacha(sock, jid, groupMetadata, senderJid, args) {
    if (!esAdmin(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo los administradores pueden usar este comando.' });
        return;
    }
    const opcion = args[0];
    if (!opcion || !['enable', 'disable', 'on', 'off'].includes(opcion)) {
        await sock.sendMessage(jid, { text: '❌ Uso: #gacha enable | disable' });
        return;
    }
    const g = getGrupo(jid);
    g.gachaOn = opcion === 'enable' || opcion === 'on';
    guardarGrupo(jid, g);
    await sock.sendMessage(jid, { text: `🎴 Gacha *${g.gachaOn ? 'activado ✅' : 'desactivado ❌'}*` });
}

async function cmdToggleNsfw(sock, jid, groupMetadata, senderJid, args) {
    if (!isOwner(senderJid)) {
        await sock.sendMessage(jid, { text: '⛔ Solo el owner del bot puede activar/desactivar NSFW.' });
        return;
    }
    const opcion = args[0];
    if (!opcion || !['enable', 'disable', 'on', 'off'].includes(opcion)) {
        await sock.sendMessage(jid, { text: '❌ Uso: #nsfw enable | disable' });
        return;
    }
    const g = getGrupo(jid);
    g.nsfw = opcion === 'enable' || opcion === 'on';
    guardarGrupo(jid, g);
    await sock.sendMessage(jid, { text: `🔞 NSFW *${g.nsfw ? 'activado ✅' : 'desactivado ❌'}*` });
}

async function cmdGroupImage(sock, jid, groupMetadata, senderJid, msg) {
    if (!esAdmin(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo los administradores pueden usar este comando.' });
        return;
    }
    const quoted = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
    const imgMsg = msg.message?.imageMessage || quoted?.imageMessage;
    if (!imgMsg) {
        await sock.sendMessage(jid, { text: '❌ Envía o responde una imagen con *#groupimage*' });
        return;
    }
    try {
        const stream = await downloadContentFromMessage(imgMsg, 'image');
        let buffer = Buffer.from([]);
        for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);
        await sock.updateProfilePicture(jid, buffer);
        await sock.sendMessage(jid, { text: '✅ Imagen del grupo actualizada.' });
    } catch {
        await sock.sendMessage(jid, { text: '❌ No pude cambiar la imagen. Necesito ser administrador.' });
    }
}

async function cmdMsgCount(sock, jid, groupMetadata, senderJid, mencionados) {
    if (!esAdmin(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo los administradores pueden usar este comando.' });
        return;
    }
    const objetivo = mencionados && mencionados.length > 0 ? mencionados[0] : senderJid;
    const u = getUsuario(objetivo);
    await sock.sendMessage(jid, {
        text: `📊 *Estadísticas de @${objetivo.split('@')[0]}*\n\n💬 Mensajes totales: *${u.mensajes || 0}*\n🎯 Nivel: *${u.nivel || 1}*\n⭐ XP: *${u.experiencia || 0}*`,
        mentions: [objetivo]
    });
}

async function cmdTopInactive(sock, jid) {
    const db = cargarUsuarios();
    const usuarios = Object.entries(db)
        .map(([jid, u]) => ({ jid, mensajes: u.mensajes || 0 }))
        .sort((a, b) => a.mensajes - b.mensajes)
        .slice(0, 10);
    let texto = '╔══════════════════╗\n║  😴 TOP INACTIVOS  ║\n╚══════════════════╝\n\n';
    for (let i = 0; i < usuarios.length; i++) {
        const u = usuarios[i];
        texto += `${i + 1}. @${u.jid.split('@')[0]} — *${u.mensajes} mensajes*\n`;
    }
    const mentions = usuarios.map(u => u.jid);
    await sock.sendMessage(jid, { text: texto, mentions });
}

async function cmdSetPrimary(sock, jid, groupMetadata, senderJid, mencionados) {
    if (!esAdmin(groupMetadata, senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo los administradores pueden usar este comando.' });
        return;
    }
    if (!mencionados || mencionados.length === 0) {
        await sock.sendMessage(jid, { text: '❌ Uso: #setprimary @bot' });
        return;
    }
    const g = getGrupo(jid);
    g.botPrimario = mencionados[0];
    guardarGrupo(jid, g);
    await sock.sendMessage(jid, {
        text: `✅ Bot primario establecido: @${mencionados[0].split('@')[0]}`,
        mentions: mencionados
    });
}

// ── #setgpname / #setgpdesc / #setgpbaner ────────────────────────────────
async function cmdSetGpName(sock, jid, groupMetadata, senderJid, args) {
    if (!groupMetadata) {
        await sock.sendMessage(jid, { text: '❌ Este comando solo funciona en grupos.' });
        return;
    }
    if (!esAdmin(groupMetadata, senderJid) && !isOwner(senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo administradores pueden cambiar el nombre del grupo.' });
        return;
    }
    const nombre = args.join(' ').trim();
    if (!nombre) {
        await sock.sendMessage(jid, { text: '❌ Uso: *#setgpname [nuevo nombre]*' });
        return;
    }
    try {
        await sock.groupUpdateSubject(jid, nombre);
        await sock.sendMessage(jid, { text: `✅ Nombre del grupo cambiado a:\n*${nombre}*` });
    } catch (err) {
        await sock.sendMessage(jid, { text: `❌ No pude cambiar el nombre: ${err.message}` });
    }
}

async function cmdSetGpDesc(sock, jid, groupMetadata, senderJid, args) {
    if (!groupMetadata) {
        await sock.sendMessage(jid, { text: '❌ Este comando solo funciona en grupos.' });
        return;
    }
    if (!esAdmin(groupMetadata, senderJid) && !isOwner(senderJid)) {
        await sock.sendMessage(jid, { text: '❌ Solo administradores pueden cambiar la descripción del grupo.' });
        return;
    }
    const desc = args.join(' ').trim();
    if (!desc) {
        await sock.sendMessage(jid, { text: '❌ Uso: *#setgpdesc [nueva descripción]*' });
        return;
    }
    try {
        await sock.groupUpdateDescription(jid, desc);
        await sock.sendMessage(jid, { text: `✅ Descripción del grupo actualizada.` });
    } catch (err) {
        await sock.sendMessage(jid, { text: `❌ No pude cambiar la descripción: ${err.message}` });
    }
}

module.exports = {
    esAdmin, esBotAdmin, verificarAntilink,
    cmdKick, cmdPromote, cmdDemote, cmdAntilink, cmdClose,
    cmdSetwelcome, cmdSetgoodbye, cmdWelcome, cmdGoodbye, cmdOnlyadmin,
    cmdOpen, cmdWarn, cmdDelwarn, cmdWarns, cmdResetwarns, cmdWarnsList, cmdSetwarnlimit, cmdTopmensajes,
    cmdTempban, cmdTempbans, cmdUntempban,
    cmdModlog, cmdClearmodlog,
    cmdMuteBot, cmdUnmuteBot, cmdMutedList,
    cmdAlerts, cmdToggleEconomy, cmdToggleGacha, cmdToggleNsfw,
    cmdGroupImage, cmdMsgCount, cmdTopInactive, cmdSetPrimary,
    cmdSetWelcomeImage, cmdDelWelcomeImage, cmdSetGoodbyeImage, cmdDelGoodbyeImage,
    cmdSetMultimediaWelcome, cmdSetMultimediaGoodbye,
    cmdLimpiarUsuarios, cmdSetGpName, cmdSetGpDesc, esAdminOOwner
};
