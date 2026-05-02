const { getUsuario, guardarUsuario } = require('./database');

// Partidas activas por grupo: { jid: { tipo, respuesta, jugador, timeout, ... } }
const partidas = new Map();

// ══════════════════════════════════════════
//  BANCO DE PREGUNTAS TRIVIA
// ══════════════════════════════════════════
const TRIVIAS = [
    // ── Matemáticas y ciencia ──────────────────────────────────────────────
    { p: '¿Cuántos lados tiene un hexágono?',                           r: '6' },
    { p: '¿Cuántos colores tiene el arcoíris?',                         r: '7' },
    { p: '¿Cuántos segundos tiene un minuto?',                          r: '60' },
    { p: '¿Cuántos huesos tiene el cuerpo humano adulto?',              r: '206' },
    { p: '¿Cuántos lados tiene un octágono?',                           r: '8' },
    { p: '¿Cuántas horas tiene un día?',                                r: '24' },
    { p: '¿Cuántos minutos tiene una hora?',                            r: '60' },
    { p: '¿Cuál es el número pi redondeado a dos decimales?',           r: '3.14' },
    { p: '¿Cuál es el elemento químico con símbolo Au?',                r: 'oro' },
    { p: '¿Cuál es el elemento químico con símbolo Fe?',                r: 'hierro' },
    { p: '¿Cuál es el elemento químico con símbolo O?',                 r: 'oxigeno' },
    { p: '¿Cuál es el elemento químico con símbolo H?',                 r: 'hidrogeno' },
    { p: '¿Cuál es el metal más liviano?',                              r: 'litio' },
    { p: '¿Cuántas patas tiene una araña?',                             r: '8' },
    { p: '¿Cuántos cromosomas tiene una célula humana normal?',         r: '46' },
    { p: '¿A qué temperatura hierve el agua (°C)?',                     r: '100' },
    { p: '¿A qué temperatura se congela el agua (°C)?',                 r: '0' },
    { p: '¿Cuántos planetas tiene el sistema solar?',                   r: '8' },
    { p: '¿Cuál es el planeta más grande del sistema solar?',           r: 'jupiter' },
    { p: '¿Cuál es el planeta más pequeño del sistema solar?',          r: 'mercurio' },
    { p: '¿Cuál es el planeta más cercano al sol?',                     r: 'mercurio' },
    { p: '¿Cuántas lunas tiene la Tierra?',                             r: '1' },
    { p: '¿Cuál es la velocidad de la luz (km/s aprox)?',               r: '300000' },
    { p: '¿Qué órgano bombea sangre en el cuerpo humano?',              r: 'corazon' },
    { p: '¿Cuántas alas tiene una abeja?',                              r: '4' },
    { p: '¿Cuántos dientes tiene un adulto humano?',                    r: '32' },

    // ── Geografía ─────────────────────────────────────────────────────────
    { p: '¿Cuál es el país más grande del mundo?',                      r: 'rusia' },
    { p: '¿En qué año llegó el hombre a la luna?',                      r: '1969' },
    { p: '¿Cuántos continentes hay en la Tierra?',                      r: '7' },
    { p: '¿Cuál es el océano más grande del mundo?',                    r: 'pacifico' },
    { p: '¿En qué continente está Brasil?',                             r: 'america' },
    { p: '¿Cuál es la capital de Japón?',                               r: 'tokio' },
    { p: '¿Cuál es la capital de Francia?',                             r: 'paris' },
    { p: '¿Cuál es la capital de México?',                              r: 'ciudad de mexico' },
    { p: '¿Cuál es la capital de Argentina?',                           r: 'buenos aires' },
    { p: '¿Cuál es la capital de España?',                              r: 'madrid' },
    { p: '¿Cuál es la capital de Italia?',                              r: 'roma' },
    { p: '¿Cuál es el río más largo del mundo?',                        r: 'nilo' },
    { p: '¿Cuál es la montaña más alta del mundo?',                     r: 'everest' },
    { p: '¿En qué país está la Torre Eiffel?',                          r: 'francia' },
    { p: '¿En qué país está la Gran Muralla China?',                    r: 'china' },
    { p: '¿Cuál es el país más poblado del mundo?',                     r: 'india' },
    { p: '¿Cuál es el desierto más grande del mundo?',                  r: 'sahara' },
    { p: '¿En qué continente está Egipto?',                             r: 'africa' },
    { p: '¿Cuál es la capital de Brasil?',                              r: 'brasilia' },
    { p: '¿En qué país está Machu Picchu?',                             r: 'peru' },
    { p: '¿Cuál es el lago más grande del mundo?',                      r: 'caspio' },

    // ── Historia y cultura ────────────────────────────────────────────────
    { p: '¿Quién escribió "Don Quijote de la Mancha"?',                 r: 'cervantes' },
    { p: '¿En qué año comenzó la Segunda Guerra Mundial?',              r: '1939' },
    { p: '¿En qué año terminó la Segunda Guerra Mundial?',              r: '1945' },
    { p: '¿Quién fue el primer presidente de Estados Unidos?',          r: 'washington' },
    { p: '¿En qué año se descubrió América?',                           r: '1492' },
    { p: '¿Quién pintó la Mona Lisa?',                                  r: 'da vinci' },
    { p: '¿Quién inventó el teléfono?',                                 r: 'bell' },
    { p: '¿En qué año cayó el muro de Berlín?',                         r: '1989' },
    { p: '¿Quién fue el primer hombre en el espacio?',                  r: 'gagarin' },
    { p: '¿En qué año se fundó Facebook?',                              r: '2004' },
    { p: '¿En qué año salió el primer iPhone?',                         r: '2007' },
    { p: '¿Quién escribió "Romeo y Julieta"?',                          r: 'shakespeare' },
    { p: '¿Cuántos anillos tiene la bandera olímpica?',                 r: '5' },

    // ── Anime ─────────────────────────────────────────────────────────────
    { p: '¿De qué anime es el personaje Goku?',                         r: 'dragon ball' },
    { p: '¿De qué anime es Naruto Uzumaki?',                            r: 'naruto' },
    { p: '¿De qué anime es Monkey D. Luffy?',                           r: 'one piece' },
    { p: '¿De qué anime es Ichigo Kurosaki?',                           r: 'bleach' },
    { p: '¿De qué anime es Levi Ackerman?',                             r: 'attack on titan' },
    { p: '¿De qué anime es Edward Elric?',                              r: 'fullmetal alchemist' },
    { p: '¿De qué anime es Tanjiro Kamado?',                            r: 'demon slayer' },
    { p: '¿De qué anime es Saitama?',                                   r: 'one punch man' },
    { p: '¿De qué anime es Gojo Satoru?',                               r: 'jujutsu kaisen' },
    { p: '¿De qué anime es Killua Zoldyck?',                            r: 'hunter x hunter' },
    { p: '¿De qué anime es Spike Spiegel?',                             r: 'cowboy bebop' },
    { p: '¿De qué anime es Zero Two?',                                  r: 'darling in the franxx' },
    { p: '¿De qué anime es Itachi Uchiha?',                             r: 'naruto' },
    { p: '¿De qué anime es Vegeta?',                                    r: 'dragon ball' },
    { p: '¿De qué anime es Mikasa Ackerman?',                           r: 'attack on titan' },
    { p: '¿De qué anime es Light Yagami?',                              r: 'death note' },
    { p: '¿De qué anime es L Lawliet?',                                 r: 'death note' },
    { p: '¿De qué anime es Deku (Midoriya)?',                           r: 'my hero academia' },
    { p: '¿De qué anime es Bakugo Katsuki?',                            r: 'my hero academia' },
    { p: '¿De qué anime es Rimuru Tempest?',                            r: 'tensura' },
    { p: '¿En qué año se estrenó el anime original de Dragon Ball Z?',  r: '1989' },

    // ── Videojuegos ───────────────────────────────────────────────────────
    { p: '¿Cuántas esmeraldas necesitas para invocar al Wither en Minecraft?', r: 'ninguna' },
    { p: '¿Cómo se llama el protagonista de The Legend of Zelda?',      r: 'link' },
    { p: '¿De qué juego es el personaje Master Chief?',                 r: 'halo' },
    { p: '¿De qué juego es el personaje Kratos?',                       r: 'god of war' },
    { p: '¿Cuántos colores tiene el cubo de Tetris más largo (pieza I)?', r: '1' },
    { p: '¿De qué juego es el personaje Lara Croft?',                   r: 'tomb raider' },
    { p: '¿Cómo se llama la princesa de Super Mario?',                  r: 'peach' },
    { p: '¿De qué juego es el personaje Geralt de Rivia?',              r: 'the witcher' },
    { p: '¿De qué juego es el personaje Cloud Strife?',                 r: 'final fantasy' },
    { p: '¿En qué consola salió por primera vez Pokemon?',              r: 'game boy' },
    { p: '¿Cuántos pokémon iniciales hay en la primera generación?',    r: '3' },

    // ── Deportes ─────────────────────────────────────────────────────────
    { p: '¿Cuántos jugadores tiene un equipo de fútbol?',               r: '11' },
    { p: '¿Cuántos jugadores tiene un equipo de baloncesto?',           r: '5' },
    { p: '¿Cuántos sets tiene un partido de tenis al mejor de 3?',      r: '3' },
    { p: '¿En qué país se inventó el fútbol?',                          r: 'inglaterra' },
    { p: '¿Cuántas medallas olímpicas puede haber por deporte (oro, plata, bronce)?', r: '3' },
    { p: '¿Cuántos puntos vale un try en rugby?',                       r: '5' },
    { p: '¿Cada cuántos años se celebra el Mundial de fútbol?',         r: '4' },

    // ── Cine y entretenimiento ────────────────────────────────────────────
    { p: '¿En qué país se inventó el manga?',                           r: 'japon' },
    { p: '¿Cómo se llama el tiburón de la película "Buscando a Nemo"?', r: 'bruce' },
    { p: '¿De qué película es el personaje Jack Sparrow?',              r: 'piratas del caribe' },
    { p: '¿En qué película aparece el personaje Simba?',                r: 'el rey leon' },
    { p: '¿Quién interpreta a Iron Man en el MCU?',                     r: 'robert downey' },
    { p: '¿De qué saga es el personaje Hermione Granger?',              r: 'harry potter' },
    { p: '¿En qué película hay un personaje llamado Forrest Gump?',     r: 'forrest gump' },
    { p: '¿Cuántas Infinity Stones hay en Marvel?',                     r: '6' },
    { p: '¿De qué película es la frase "Hakuna Matata"?',               r: 'el rey leon' },
    { p: '¿En qué año salió la película Titanic?',                      r: '1997' },
];

// ══════════════════════════════════════════
//  BANCO DE PALABRAS — AHORCADO
// ══════════════════════════════════════════
const PALABRAS_AHORCADO = [
    // animales
    'cocodrilo','mariposa','tortuga','pingüino','delfin','jaguar','camello','cangrejo','gorila','halcon',
    // naturaleza
    'volcan','tornado','galaxia','relámpago','glaciar','tsunami','desierto','cascada','nebulosa','arrecife',
    // comida
    'albondiga','enchilada','guacamole','quesadilla','empanada','chocolate','hamburguesa','tamarindo','horchata','esquite',
    // anime / cultura pop
    'shinigami','kunai','hokage','sharingan','bankai','jutsu','katana','sensei','dattebayo','nakama',
    // videojuegos
    'dungeon','respawn','crafteo','inventario','habilidad','combate','escudo','pocion','dragón','castillo',
    // general
    'aventura','misterio','galaxia','piramide','laberinto','tesoro','fantasma','vampiro','guerrero','hechizo',
    'universo','horizonte','libertad','esperanza','fortaleza','centinela','emboscada','tormenta','brujula','leyenda',
];

function dibujarAhorcado(errores) {
    const etapas = [
        '╔═══╗\n║    \n║    \n║    \n╚════',
        '╔═══╗\n║   😵\n║    \n║    \n╚════',
        '╔═══╗\n║   😵\n║    |\n║    \n╚════',
        '╔═══╗\n║   😵\n║   /|\n║    \n╚════',
        '╔═══╗\n║   😵\n║   /|\\\n║    \n╚════',
        '╔═══╗\n║   😵\n║   /|\\\n║   / \n╚════',
        '╔═══╗\n║   😵\n║   /|\\\n║   / \\\n╚════',
    ];
    return etapas[Math.min(errores, 6)];
}

function mostrarPalabra(palabra, adivinadas) {
    return palabra.split('').map(l => (adivinadas.has(l) ? l.toUpperCase() : '_')).join(' ');
}

// ══════════════════════════════════════════
//  BANCO DE PALABRAS — SCRAMBLE
// ══════════════════════════════════════════
const PALABRAS_SCRAMBLE = [
    // 4 letras
    { p: 'gato', cat: '🐱' }, { p: 'luna', cat: '🌙' }, { p: 'amor', cat: '❤️' },
    { p: 'roca', cat: '🪨' }, { p: 'fuego', cat: '🔥' }, { p: 'agua', cat: '💧' },
    // 5 letras
    { p: 'anime', cat: '⛩️' }, { p: 'ninja', cat: '🥷' }, { p: 'katana', cat: '⚔️' },
    { p: 'comet', cat: '☄️' }, { p: 'robot', cat: '🤖' }, { p: 'bruja', cat: '🧙' },
    { p: 'playa', cat: '🏖️' }, { p: 'tigre', cat: '🐯' }, { p: 'flecha', cat: '🏹' },
    // 6 letras
    { p: 'dragon', cat: '🐲' }, { p: 'magia', cat: '✨' }, { p: 'espada', cat: '🗡️' },
    { p: 'nube', cat: '☁️' }, { p: 'pirata', cat: '🏴‍☠️' }, { p: 'samurai', cat: '⚔️' },
    { p: 'bosque', cat: '🌲' }, { p: 'trueno', cat: '⚡' }, { p: 'ciudad', cat: '🏙️' },
    // 7+ letras
    { p: 'castillo', cat: '🏰' }, { p: 'universo', cat: '🌌' }, { p: 'volcán', cat: '🌋' },
    { p: 'tesoro', cat: '💰' }, { p: 'galaxia', cat: '🌠' }, { p: 'misterio', cat: '🔮' },
    { p: 'fantasma', cat: '👻' }, { p: 'guerrero', cat: '🪖' }, { p: 'leyenda', cat: '📜' },
    { p: 'tormenta', cat: '🌩️' }, { p: 'laberinto', cat: '🌀' },
];

function scrambleWord(palabra) {
    const arr = palabra.split('');
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    // Si quedó igual, forzar cambio
    if (arr.join('') === palabra && palabra.length > 1) {
        [arr[0], arr[1]] = [arr[1], arr[0]];
    }
    return arr.join('').toUpperCase();
}

// ══════════════════════════════════════════
//  BANCO DE PERSONAJES — #QUIEN
// ══════════════════════════════════════════
const PERSONAJES_QUIEN = [
    { nombre: 'naruto', pistas: ['Es un ninja de pelo rubio con marcas en las mejillas.', 'Su sueño es convertirse en Hokage de su aldea.', 'Su jutsu más famoso es el Rasengan y su técnica del Kage Bunshin.'] },
    { nombre: 'goku', pistas: ['Es un guerrero de una raza extraterrestre de guerreros de élite.', 'Tiene el pelo negro pero puede volverse rubio cuando se transforma.', 'Su técnica más famosa es el Kamehameha y ama comer.'] },
    { nombre: 'luffy', pistas: ['Es un chico de sombrero de paja que quiere ser el Rey de los Piratas.', 'Comió una fruta del diablo que convirtió su cuerpo en hule.', 'Su tripulación se llama los Sombreros de Paja.'] },
    { nombre: 'link', pistas: ['Es un héroe vestido de verde que porta un escudo y una espada legendaria.', 'Siempre salva a la misma princesa en su mundo de fantasía.', 'Aparece en "The Legend of Zelda" y lleva la Espada Maestra.'] },
    { nombre: 'light yagami', pistas: ['Es un estudiante brillante que encuentra un cuaderno sobrenatural.', 'Con ese cuaderno puede matar a quien sea con solo escribir su nombre.', 'Se autodenomina Kira y su archirrival es un detective llamado L.'] },
    { nombre: 'saitama', pistas: ['Es un héroe que hace ejercicio de hobby.', 'Puede derrotar a cualquier enemigo de un solo golpe.', 'Está calvo y usa una capa amarilla. Es protagonista de "One Punch Man".'] },
    { nombre: 'mario', pistas: ['Es un fontanero italiano con bigote y overol azul.', 'Su misión más famosa es rescatar a la Princesa Peach.', 'Salta sobre hongos y su enemigo principal es Bowser.'] },
    { nombre: 'batman', pistas: ['Es un millonario que de noche protege su ciudad disfrazado.', 'No tiene superpoderes pero es experto en artes marciales y tecnología.', 'Su ciudad se llama Gotham y su alter ego es Bruce Wayne.'] },
    { nombre: 'hermione granger', pistas: ['Es una joven bruja conocida por ser muy inteligente y estudiosa.', 'Su mejor amigo es el niño mago más famoso del mundo.', 'Aparece en la saga de Harry Potter y lleva una varita mágica.'] },
    { nombre: 'eren yeager', pistas: ['Es un joven que vive dentro de murallas que protegen a la humanidad.', 'Puede transformarse en un gigante de 15 metros.', 'Es el protagonista de "Attack on Titan" y busca llegar al mar.'] },
    { nombre: 'kratos', pistas: ['Es un guerrero implacable de cabeza rapada cubierto de cenizas blancas.', 'Antes era el Dios de la Guerra en la mitología griega.', 'En su aventura más reciente viaja con su hijo Atreus por la mitología nórdica.'] },
    { nombre: 'pikachu', pistas: ['Es una criatura pequeña, amarilla con orejas negras y mejillas rojas.', 'Puede lanzar descargas eléctricas poderosas.', 'Es la mascota oficial de Pokémon y el compañero más famoso de Ash.'] },
    { nombre: 'gojo satoru', pistas: ['Es un maestro de jujutsu con cabello blanco y ojos celestes que esconde con una venda.', 'Su técnica es considerada la más poderosa en su universo.', 'Aparece en "Jujutsu Kaisen" y suele decir que es el más fuerte.'] },
    { nombre: 'levi ackerman', pistas: ['Es el soldado más fuerte de la humanidad dentro de sus murallas.', 'Es famoso por su técnica de espadas y su expresión seria.', 'Pertenece al Cuerpo de Exploración en "Attack on Titan".'] },
    { nombre: 'cloud strife', pistas: ['Es un mercenario de cabello rubio puntiagudo con una espada enorme.', 'Fue miembro de una organización de élite llamada SOLDIER.', 'Es el protagonista de Final Fantasy VII.'] },
];

// ══════════════════════════════════════════
//  TRIVIA
// ══════════════════════════════════════════
async function cmdTrivia(sock, jid, senderJid) {
    if (partidas.has(jid)) {
        await sock.sendMessage(jid, { text: '⚠️ Ya hay un minijuego activo. Respóndelo primero.' });
        return;
    }
    const q = TRIVIAS[Math.floor(Math.random() * TRIVIAS.length)];
    const premio = Math.floor(Math.random() * 200) + 100;

    const timeout = setTimeout(async () => {
        if (partidas.get(jid)?.tipo === 'trivia') {
            partidas.delete(jid);
            await sock.sendMessage(jid, { text: `⏰ *¡Tiempo agotado!*\nLa respuesta era: *${q.r}*` }).catch(() => {});
        }
    }, 30000);

    partidas.set(jid, { tipo: 'trivia', respuesta: q.r, premio, timeout });

    await sock.sendMessage(jid, {
        text: `🧠 *¡TRIVIA!*\n\n❓ *${q.p}*\n\n💰 Premio: *${premio} ⓃNexCoins*\n⏳ Tienes *30 segundos* para responder.`
    });
}

// ══════════════════════════════════════════
//  MATEMÁTICAS
// ══════════════════════════════════════════
async function cmdMath(sock, jid, senderJid, args = []) {
    if (partidas.has(jid)) {
        await sock.sendMessage(jid, { text: '⚠️ Ya hay un minijuego activo. Termínalo primero.' });
        return;
    }

    // Dificultad: #math facil | normal | dificil
    const dif = (args[0] || 'normal').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    let a, b, op, respuesta, segundos, premioBase;

    if (['facil', 'easy', 'f'].includes(dif)) {
        op = ['+', '-'][Math.floor(Math.random() * 2)];
        if (op === '+') { a = Math.floor(Math.random() * 50) + 1; b = Math.floor(Math.random() * 50) + 1; respuesta = a + b; }
        else { a = Math.floor(Math.random() * 50) + 20; b = Math.floor(Math.random() * a); respuesta = a - b; }
        segundos = 25;
        premioBase = 60;
    } else if (['dificil', 'difícil', 'hard', 'd'].includes(dif)) {
        const ops = ['+', '-', '*', '/'];
        op = ops[Math.floor(Math.random() * ops.length)];
        if (op === '+') { a = Math.floor(Math.random() * 5000) + 1000; b = Math.floor(Math.random() * 5000) + 1000; respuesta = a + b; }
        else if (op === '-') { a = Math.floor(Math.random() * 5000) + 1000; b = Math.floor(Math.random() * a); respuesta = a - b; }
        else if (op === '*') { a = Math.floor(Math.random() * 80) + 20; b = Math.floor(Math.random() * 80) + 20; respuesta = a * b; }
        else { b = Math.floor(Math.random() * 20) + 2; respuesta = Math.floor(Math.random() * 50) + 5; a = b * respuesta; }
        segundos = 25;
        premioBase = 250;
    } else {
        // normal (igual al original)
        const ops = ['+', '-', '*'];
        op = ops[Math.floor(Math.random() * ops.length)];
        if (op === '+') { a = Math.floor(Math.random() * 500) + 1; b = Math.floor(Math.random() * 500) + 1; respuesta = a + b; }
        else if (op === '-') { a = Math.floor(Math.random() * 500) + 100; b = Math.floor(Math.random() * a); respuesta = a - b; }
        else { a = Math.floor(Math.random() * 30) + 1; b = Math.floor(Math.random() * 30) + 1; respuesta = a * b; }
        segundos = 20;
        premioBase = 100;
    }

    const opSym = op === '*' ? '×' : op === '/' ? '÷' : op;
    const premio = premioBase + Math.floor(Math.random() * 80);
    const difLabel = ['facil', 'easy', 'f'].includes(dif) ? '🟢 Fácil'
        : ['dificil', 'difícil', 'hard', 'd'].includes(dif) ? '🔴 Difícil' : '🟡 Normal';

    const timeout = setTimeout(async () => {
        if (partidas.get(jid)?.tipo === 'math') {
            partidas.delete(jid);
            await sock.sendMessage(jid, { text: `⏰ *¡Tiempo!*\nLa respuesta era: *${respuesta}*` }).catch(() => {});
        }
    }, segundos * 1000);

    partidas.set(jid, { tipo: 'math', respuesta: String(respuesta), premio, timeout });

    await sock.sendMessage(jid, {
        text: `🧮 *¡MATEMÁTICAS!* — ${difLabel}\n\n🔢 *¿Cuánto es ${a} ${opSym} ${b}?*\n\n💰 Premio: *${premio} ⓃNexCoins*\n⏳ Tienes *${segundos} segundos*\n\n_Modos: #math facil | normal | dificil_`
    });
}

// ══════════════════════════════════════════
//  PIEDRA · PAPEL · TIJERA (#ppt)
// ══════════════════════════════════════════
async function cmdPpt(sock, jid, senderJid, args = []) {
    const eleccion = (args[0] || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const opciones = {
        piedra: '🪨', roca: '🪨', rock: '🪨', r: '🪨',
        papel: '📄', paper: '📄', p: '📄',
        tijera: '✂️', tijeras: '✂️', scissors: '✂️', t: '✂️', s: '✂️'
    };
    if (!opciones[eleccion]) {
        await sock.sendMessage(jid, {
            text: '❌ Uso: *#ppt [piedra | papel | tijera]*\nEjemplo: *#ppt piedra*'
        });
        return;
    }

    const normalizar = e => {
        if (['piedra', 'roca', 'rock', 'r'].includes(e)) return 'piedra';
        if (['papel', 'paper', 'p'].includes(e)) return 'papel';
        return 'tijera';
    };
    const eleccionUsuario = normalizar(eleccion);
    const elecciones = ['piedra', 'papel', 'tijera'];
    const eleccionBot = elecciones[Math.floor(Math.random() * 3)];
    const emojiUser = opciones[eleccion];
    const emojiBot = opciones[eleccionBot];

    const u = getUsuario(senderJid);
    let resultado, premio = 0;

    if (eleccionUsuario === eleccionBot) {
        resultado = '🤝 *¡EMPATE!*';
    } else if (
        (eleccionUsuario === 'piedra' && eleccionBot === 'tijera') ||
        (eleccionUsuario === 'papel' && eleccionBot === 'piedra') ||
        (eleccionUsuario === 'tijera' && eleccionBot === 'papel')
    ) {
        premio = Math.floor(Math.random() * 100) + 50;
        u.monedas = (u.monedas || 0) + premio;
        if (!u.contadores) u.contadores = {};
        u.contadores.ganadosPpt = (u.contadores.ganadosPpt || 0) + 1;
        guardarUsuario(senderJid, u);
        resultado = `🎉 *¡GANASTE!* +*${premio} ⓃNexCoins*`;
    } else {
        const perdida = Math.floor(Math.random() * 50) + 20;
        const real = Math.min(perdida, u.monedas || 0);
        u.monedas = (u.monedas || 0) - real;
        guardarUsuario(senderJid, u);
        resultado = `😢 *Perdiste* —*${real} ⓃNexCoins*`;
    }

    await sock.sendMessage(jid, {
        text: `✊✋✌️ *PIEDRA · PAPEL · TIJERA*\n\n👤 Tú: ${emojiUser} _${eleccionUsuario}_\n🤖 Bot: ${emojiBot} _${eleccionBot}_\n\n${resultado}\n💰 Saldo: *${u.monedas} ⓃNexCoins*`
    });
}

// ══════════════════════════════════════════
//  ADIVINAR NÚMERO
// ══════════════════════════════════════════
async function cmdGuess(sock, jid, senderJid) {
    if (partidas.has(jid)) {
        await sock.sendMessage(jid, { text: '⚠️ Ya hay un minijuego activo.' });
        return;
    }
    const numero = Math.floor(Math.random() * 100) + 1;
    const premio = Math.floor(Math.random() * 300) + 150;

    const timeout = setTimeout(async () => {
        if (partidas.get(jid)?.tipo === 'guess') {
            partidas.delete(jid);
            await sock.sendMessage(jid, { text: `⏰ *¡Tiempo!*\nEl número era: *${numero}*` }).catch(() => {});
        }
    }, 60000);

    partidas.set(jid, { tipo: 'guess', numero, intentos: 0, premio, timeout });

    await sock.sendMessage(jid, {
        text: `🎯 *¡ADIVINA EL NÚMERO!*\n\nPienso en un número del *1 al 100*.\n¡Tienes *5 intentos* para adivinarlo!\n\n💰 Premio: *${premio} ⓃNexCoins*\n⏳ Tiempo: *60 segundos*\n\n_Escribe solo el número._`
    });
}

// ══════════════════════════════════════════
//  CADENA DE PALABRAS
// ══════════════════════════════════════════
async function cmdWordchain(sock, jid, senderJid) {
    if (partidas.has(jid)) {
        await sock.sendMessage(jid, { text: '⚠️ Ya hay un minijuego activo.' });
        return;
    }
    const palabrasInicio = ['gato', 'amor', 'roca', 'luna', 'cielo', 'plato', 'naranja', 'anime', 'espada', 'dragon'];
    const primera = palabrasInicio[Math.floor(Math.random() * palabrasInicio.length)];
    const usadas = new Set([primera]);
    const ultima = primera.slice(-1);

    partidas.set(jid, {
        tipo: 'wordchain',
        ultimaLetra: ultima,
        usadas,
        participantes: new Map(),
        ronda: 1,
    });

    await sock.sendMessage(jid, {
        text: `🔤 *¡CADENA DE PALABRAS!*\n\nRegla: la siguiente palabra debe comenzar con la última letra de la anterior.\n\n🟢 Palabra inicial: *${primera.toUpperCase()}*\n➡️ Siguiente debe empezar con: *${ultima.toUpperCase()}*\n\n💰 Cada palabra vale *50 ⓃNexCoins*\n_Escribe una palabra para jugar. Usa #stopgame para terminar._`
    });
}

// ══════════════════════════════════════════
//  AHORCADO
// ══════════════════════════════════════════
async function cmdAhorcado(sock, jid, senderJid) {
    if (partidas.has(jid)) {
        await sock.sendMessage(jid, { text: '⚠️ Ya hay un minijuego activo. Usa *#stopgame* para terminarlo.' });
        return;
    }
    const palabra = PALABRAS_AHORCADO[Math.floor(Math.random() * PALABRAS_AHORCADO.length)];
    const premio  = Math.floor(Math.random() * 250) + 150;

    const timeout = setTimeout(async () => {
        if (partidas.get(jid)?.tipo === 'ahorcado') {
            partidas.delete(jid);
            await sock.sendMessage(jid, { text: `⏰ *¡Tiempo agotado!*\nLa palabra era: *${palabra.toUpperCase()}*` }).catch(() => {});
        }
    }, 120000);

    partidas.set(jid, { tipo: 'ahorcado', palabra, adivinadas: new Set(), erroneas: new Set(), premio, timeout });

    const display = mostrarPalabra(palabra, new Set());
    await sock.sendMessage(jid, {
        text: `🪓 *¡AHORCADO!*\n\n${dibujarAhorcado(0)}\n\n📝 Palabra: *${display}*\n🔤 Letras: ${palabra.length}\n\n💰 Premio: *${premio} ⓃNexCoins*\n⏳ Tiempo: *2 minutos*\n\n_Escribe una letra para adivinar. También puedes escribir la palabra completa._`
    });
}

// ══════════════════════════════════════════
//  SCRAMBLE
// ══════════════════════════════════════════
async function cmdScramble(sock, jid, senderJid) {
    if (partidas.has(jid)) {
        await sock.sendMessage(jid, { text: '⚠️ Ya hay un minijuego activo. Usa *#stopgame* para terminarlo.' });
        return;
    }
    const entrada  = PALABRAS_SCRAMBLE[Math.floor(Math.random() * PALABRAS_SCRAMBLE.length)];
    const revuelta = scrambleWord(entrada.p);
    const premio   = Math.floor(Math.random() * 150) + 80;

    const timeout = setTimeout(async () => {
        if (partidas.get(jid)?.tipo === 'scramble') {
            partidas.delete(jid);
            await sock.sendMessage(jid, { text: `⏰ *¡Tiempo!*\nLa palabra era: *${entrada.p.toUpperCase()}* ${entrada.cat}` }).catch(() => {});
        }
    }, 30000);

    partidas.set(jid, { tipo: 'scramble', palabra: entrada.p, emoji: entrada.cat, revuelta, premio, timeout });

    await sock.sendMessage(jid, {
        text: `🔀 *¡DESCIFRA LA PALABRA!*\n\n🔤 Letras revueltas: *${revuelta}*\n\n💰 Premio: *${premio} ⓃNexCoins*\n⏳ Tienes *30 segundos*\n\n_Escribe la palabra correcta para ganar._`
    });
}

// ══════════════════════════════════════════
//  ¿QUIÉN SOY? (adivina el personaje)
// ══════════════════════════════════════════
async function cmdQuien(sock, jid, senderJid) {
    if (partidas.has(jid)) {
        await sock.sendMessage(jid, { text: '⚠️ Ya hay un minijuego activo. Usa *#stopgame* para terminarlo.' });
        return;
    }
    const p      = PERSONAJES_QUIEN[Math.floor(Math.random() * PERSONAJES_QUIEN.length)];
    const premio = [300, 200, 100]; // por pista 1, 2, 3

    await sock.sendMessage(jid, {
        text: `🕵️ *¿QUIÉN SOY?*\n\n🟡 *Pista 1:* _${p.pistas[0]}_\n\n💰 Acertar ahora: *${premio[0]} ⓃNexCoins*\n⏳ Segunda pista en *15 segundos*...\n\n_Escribe el nombre del personaje._`
    });

    const t2 = setTimeout(async () => {
        if (partidas.get(jid)?.tipo !== 'quien') return;
        partidas.get(jid).pista = 1;
        await sock.sendMessage(jid, {
            text: `🟠 *Pista 2:* _${p.pistas[1]}_\n\n💰 Acertar ahora: *${premio[1]} ⓃNexCoins*\n⏳ Última pista en *15 segundos*...`
        }).catch(() => {});
    }, 15000);

    const t3 = setTimeout(async () => {
        if (partidas.get(jid)?.tipo !== 'quien') return;
        partidas.get(jid).pista = 2;
        await sock.sendMessage(jid, {
            text: `🔴 *Pista 3 (última):* _${p.pistas[2]}_\n\n💰 Acertar ahora: *${premio[2]} ⓃNexCoins*\n⏳ Se acaba en *15 segundos*...`
        }).catch(() => {});
    }, 30000);

    const timeout = setTimeout(async () => {
        if (partidas.get(jid)?.tipo === 'quien') {
            partidas.delete(jid);
            await sock.sendMessage(jid, { text: `⏰ *¡Nadie lo adivinó!*\nEl personaje era: *${p.nombre.toUpperCase()}*` }).catch(() => {});
        }
    }, 45000);

    partidas.set(jid, { tipo: 'quien', nombre: p.nombre, pista: 0, premio, t2, t3, timeout });
}

// ══════════════════════════════════════════
//  PROCESAR RESPUESTAS (llamar desde handler)
// ══════════════════════════════════════════
async function procesarRespuesta(sock, jid, senderJid, texto, pushName) {
    const partida = partidas.get(jid);
    if (!partida) return false;

    const respuestaLimpia = texto.trim().toLowerCase();

    // AHORCADO
    if (partida.tipo === 'ahorcado') {
        const letra = respuestaLimpia.replace(/\s/g, '');
        const norm  = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        // Intento de palabra completa
        if (letra.length > 1) {
            if (norm(letra) === norm(partida.palabra)) {
                clearTimeout(partida.timeout);
                partidas.delete(jid);
                const u = getUsuario(senderJid);
                u.monedas = (u.monedas || 0) + partida.premio;
                if (!u.contadores) u.contadores = {};
                u.contadores.ganadosAhorcado = (u.contadores.ganadosAhorcado || 0) + 1;
                guardarUsuario(senderJid, u);
                await sock.sendMessage(jid, {
                    text: `🎉 *¡@${senderJid.split('@')[0]} adivinó la palabra completa!*\n\n✅ Era: *${partida.palabra.toUpperCase()}*\n💰 Ganaste *${partida.premio} ⓃNexCoins*!`,
                    mentions: [senderJid]
                });
                return true;
            }
            return false;
        }
        if (!letra || !/^[a-záéíóúüñ]$/i.test(letra)) return false;
        const l = norm(letra);
        if (partida.adivinadas.has(l) || partida.erroneas.has(l)) {
            await sock.sendMessage(jid, { text: `⚠️ La letra *${l.toUpperCase()}* ya fue usada.` });
            return true;
        }
        const palabraNorm = norm(partida.palabra);
        if (palabraNorm.includes(l)) {
            partida.adivinadas.add(l);
            // Marcar letras adivinadas considerando tildes
            const display = partida.palabra.split('').map(c => partida.adivinadas.has(norm(c)) ? c.toUpperCase() : '_').join(' ');
            const gano    = norm(partida.palabra).split('').every(c => partida.adivinadas.has(c));
            if (gano) {
                clearTimeout(partida.timeout);
                partidas.delete(jid);
                const u = getUsuario(senderJid);
                u.monedas = (u.monedas || 0) + partida.premio;
                if (!u.contadores) u.contadores = {};
                u.contadores.ganadosAhorcado = (u.contadores.ganadosAhorcado || 0) + 1;
                guardarUsuario(senderJid, u);
                await sock.sendMessage(jid, {
                    text: `🎉 *¡@${senderJid.split('@')[0]} completó la palabra!*\n\n✅ *${partida.palabra.toUpperCase()}*\n💰 Ganaste *${partida.premio} ⓃNexCoins*!`,
                    mentions: [senderJid]
                });
            } else {
                await sock.sendMessage(jid, {
                    text: `✅ *¡Letra correcta!*\n\n${dibujarAhorcado(partida.erroneas.size)}\n\n📝 *${display}*\n❌ Letras erróneas: ${[...partida.erroneas].map(x => x.toUpperCase()).join(' ') || '—'}`
                });
            }
        } else {
            partida.erroneas.add(l);
            const display = partida.palabra.split('').map(c => partida.adivinadas.has(norm(c)) ? c.toUpperCase() : '_').join(' ');
            if (partida.erroneas.size >= 6) {
                clearTimeout(partida.timeout);
                partidas.delete(jid);
                await sock.sendMessage(jid, {
                    text: `💀 *¡Se acabaron los intentos!*\n\n${dibujarAhorcado(6)}\n\nLa palabra era: *${partida.palabra.toUpperCase()}*`
                });
            } else {
                await sock.sendMessage(jid, {
                    text: `❌ *Letra incorrecta* (${partida.erroneas.size}/6)\n\n${dibujarAhorcado(partida.erroneas.size)}\n\n📝 *${display}*\n❌ Erróneas: ${[...partida.erroneas].map(x => x.toUpperCase()).join(' ')}`
                });
            }
        }
        return true;
    }

    // SCRAMBLE
    if (partida.tipo === 'scramble') {
        const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
        if (norm(respuestaLimpia) === norm(partida.palabra)) {
            clearTimeout(partida.timeout);
            partidas.delete(jid);
            const u = getUsuario(senderJid);
            u.monedas = (u.monedas || 0) + partida.premio;
            if (!u.contadores) u.contadores = {};
            u.contadores.ganadosScramble = (u.contadores.ganadosScramble || 0) + 1;
            guardarUsuario(senderJid, u);
            await sock.sendMessage(jid, {
                text: `🔀 *¡CORRECTO, @${senderJid.split('@')[0]}!*\n\n✅ La palabra era: *${partida.palabra.toUpperCase()}* ${partida.emoji}\n💰 Ganaste *${partida.premio} ⓃNexCoins*!`,
                mentions: [senderJid]
            });
            return true;
        }
        return false;
    }

    // QUIEN SOY
    if (partida.tipo === 'quien') {
        const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
        if (norm(respuestaLimpia).includes(norm(partida.nombre)) || norm(partida.nombre).includes(norm(respuestaLimpia))) {
            const premioPista = partida.premio[Math.min(partida.pista, 2)];
            clearTimeout(partida.timeout);
            clearTimeout(partida.t2);
            clearTimeout(partida.t3);
            partidas.delete(jid);
            const u = getUsuario(senderJid);
            u.monedas = (u.monedas || 0) + premioPista;
            if (!u.contadores) u.contadores = {};
            u.contadores.ganadosQuien = (u.contadores.ganadosQuien || 0) + 1;
            guardarUsuario(senderJid, u);
            await sock.sendMessage(jid, {
                text: `🕵️ *¡@${senderJid.split('@')[0]} lo adivinó!*\n\n✅ Era: *${partida.nombre.toUpperCase()}*\n💰 Ganaste *${premioPista} ⓃNexCoins*! (pista ${partida.pista + 1}/3)`,
                mentions: [senderJid]
            });
            return true;
        }
        return false;
    }

    // WORDCHAIN - cooldown por usuario
    if (partida.tipo === 'wordchain') {
        const ahora = Date.now();
        const cooldownWC = 3000; // 3 segundos entre palabras por usuario
        const ultimoWC = partida.ultimosUsuarios?.get(senderJid) || 0;
        if (ahora - ultimoWC < cooldownWC) return false; // silencioso, ignorar
    }

    // TRIVIA
    if (partida.tipo === 'trivia') {
        const normalize = s => s.toLowerCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ');
        if (normalize(respuestaLimpia).includes(normalize(partida.respuesta))) {
            clearTimeout(partida.timeout);
            partidas.delete(jid);
            const u = getUsuario(senderJid);
            u.monedas = (u.monedas || 0) + partida.premio;
            if (!u.contadores) u.contadores = {};
            u.contadores.ganadosTrivia = (u.contadores.ganadosTrivia || 0) + 1;
            guardarUsuario(senderJid, u);
            await sock.sendMessage(jid, {
                text: `✅ *¡CORRECTO, @${senderJid.split('@')[0]}!*\n\n🎉 Respuesta: *${partida.respuesta}*\n💰 Ganaste *${partida.premio} ⓃNexCoins*!`,
                mentions: [senderJid]
            });
            return true;
        }
        return false;
    }

    // MATH
    if (partida.tipo === 'math') {
        if (respuestaLimpia === partida.respuesta) {
            clearTimeout(partida.timeout);
            partidas.delete(jid);
            const u = getUsuario(senderJid);
            u.monedas = (u.monedas || 0) + partida.premio;
            if (!u.contadores) u.contadores = {};
            u.contadores.ganadosMath = (u.contadores.ganadosMath || 0) + 1;
            guardarUsuario(senderJid, u);
            await sock.sendMessage(jid, {
                text: `✅ *¡CORRECTO, @${senderJid.split('@')[0]}!*\n\n💰 Ganaste *${partida.premio} ⓃNexCoins*!`,
                mentions: [senderJid]
            });
            return true;
        }
        return false;
    }

    // GUESS
    if (partida.tipo === 'guess') {
        const num = parseInt(respuestaLimpia);
        if (isNaN(num) || num < 1 || num > 100) return false;
        partida.intentos++;
        if (num === partida.numero) {
            clearTimeout(partida.timeout);
            partidas.delete(jid);
            const u = getUsuario(senderJid);
            u.monedas = (u.monedas || 0) + partida.premio;
            guardarUsuario(senderJid, u);
            await sock.sendMessage(jid, {
                text: `🎯 *¡ADIVINASTE, @${senderJid.split('@')[0]}!*\n\nEl número era *${num}* ✅\n💰 Ganaste *${partida.premio} ⓃNexCoins*!`,
                mentions: [senderJid]
            });
            return true;
        }
        if (partida.intentos >= 5) {
            clearTimeout(partida.timeout);
            partidas.delete(jid);
            await sock.sendMessage(jid, { text: `❌ Sin más intentos. El número era *${partida.numero}*` });
            return true;
        }
        const pista = num < partida.numero ? '📈 ¡Más alto!' : '📉 ¡Más bajo!';
        await sock.sendMessage(jid, {
            text: `${pista} Intento *${partida.intentos}/5*`
        });
        return true;
    }

    // WORDCHAIN
    if (partida.tipo === 'wordchain') {
        const ahora = Date.now();
        const palabra = respuestaLimpia.replace(/[^a-záéíóúüñ]/gi, '').toLowerCase();
        if (!palabra || palabra.length < 2) return false;
        if (!palabra.startsWith(partida.ultimaLetra)) return false;
        if (partida.usadas.has(palabra)) {
            await sock.sendMessage(jid, { text: `❌ "*${palabra}*" ya fue usada. Elige otra.` });
            return true;
        }
        // Registrar cooldown del usuario
        if (!partida.ultimosUsuarios) partida.ultimosUsuarios = new Map();
        partida.ultimosUsuarios.set(senderJid, ahora);
        partida.usadas.add(palabra);
        partida.ultimaLetra = palabra.slice(-1);
        partida.ronda++;
        const u = getUsuario(senderJid);
        u.monedas = (u.monedas || 0) + 50;
        guardarUsuario(senderJid, u);
        if (!partida.participantes) partida.participantes = new Map();
        partida.participantes.set(senderJid, (partida.participantes.get(senderJid) || 0) + 1);
        // Máximo 150 palabras por sesión
        const MAX_PALABRAS = 150;
        if (partida.ronda > MAX_PALABRAS) {
            clearTimeout(partida.timeout);
            partidas.delete(jid);
            let top = `🏆 *¡Cadena de ${MAX_PALABRAS} palabras completada!*\n\n`;
            partida.participantes.forEach((puntos, uid) => {
                top += `@${uid.split('@')[0]}: *${puntos}* palabras (+${puntos * 50} ⓃNC)\n`;
            });
            await sock.sendMessage(jid, { text: top, mentions: [...partida.participantes.keys()] });
            return true;
        }
        await sock.sendMessage(jid, {
            text: `✅ *${palabra.toUpperCase()}* — +50 ⓃNC a @${senderJid.split('@')[0]}\n➡️ Siguiente: empieza con *${partida.ultimaLetra.toUpperCase()}* | Ronda *${partida.ronda}/${MAX_PALABRAS}*`,
            mentions: [senderJid]
        });
        return true;
    }

    return false;
}

async function cmdStopGame(sock, jid, senderJid) {
    const partida = partidas.get(jid);
    if (!partida) {
        await sock.sendMessage(jid, { text: '❌ No hay ningún minijuego activo.' });
        return;
    }
    if (partida.timeout) clearTimeout(partida.timeout);
    if (partida.tipo === 'wordchain' && partida.participantes?.size > 0) {
        let top = '🏆 *Resultados de la cadena:*\n';
        partida.participantes.forEach((puntos, uid) => {
            top += `\n@${uid.split('@')[0]}: *${puntos}* palabras (+${puntos * 50} ⓃNexCoins)`;
        });
        partidas.delete(jid);
        await sock.sendMessage(jid, { text: top, mentions: [...partida.participantes.keys()] });
        return;
    }
    partidas.delete(jid);
    await sock.sendMessage(jid, { text: '🛑 Minijuego terminado.' });
}

module.exports = { cmdTrivia, cmdMath, cmdGuess, cmdWordchain, cmdStopGame, cmdPpt, cmdAhorcado, cmdScramble, cmdQuien, procesarRespuesta };
