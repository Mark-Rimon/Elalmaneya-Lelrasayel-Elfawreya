import { io 
       , db
       , app
       , server
       , PORT          
       , local_ip
       , print_network_addresses } from './definition.js';
import { readSQL                 } from './handleSQL.js';
import { router, COOKIE_OPTIONS  } from './routes.js';
import { broadcast_stats         } from './realtime.js';
import { message_listeners
       , chatroom_listeners      } from './listeners.js';
import { log_in                  } from './session_control.js';
import { authenticate_session    } from './authentication.js';
import { join_user_chatrooms     } from './chatroom_socket.js';

//Print the docker bridge ip for backend       
server.listen(PORT, "0.0.0.0", () => {       
   console.log(`Server running on http://${local_ip}:${PORT}`);
});

//print the network address to connect to from other devices
print_network_addresses();

//create any missing tables (safe on every start: CREATE TABLE IF NOT EXISTS keeps the data)
//db.exec(readSQL('drop.sql')); //uncomment only to wipe the database
db.exec(readSQL('schema.sql'));

/*
=========================================================================
---MIDDLEWARE---
=========================================================================
*/
//CORS: the page comes from port 5173 and calls port 3000, so the browser
//needs permission to send our cookie across the two ports
app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') { res.sendStatus(204); return; }
    next();
});

//health check (the live numbers are at GET /api/stats once logged in)
app.get("/", (_req, res) => {
  res.json({ message: 'Elalmaneya server is running' });
});

//accounts, chatrooms, messages, SSE and statistics
app.use(router);

//the four routes below dump whole tables (including session tokens),
//so they only work when the server is started with DEBUG_ROUTES=true
app.use(['/api/users', '/api/chatrooms', '/api/messages', '/api/sessions'], (_req, res, next) => {
    if (process.env.DEBUG_ROUTES !== 'true') { res.sendStatus(404); return; }
    next();
});

app.get("/api/users", (_req, res) => {

    const users = db
    .prepare(`
        SELECT *
        FROM User
        `)
    .all();

    res.json(users);

});
app.get("/api/chatrooms", (_req, res) => {

    const chatrooms = db
    .prepare(`
        SELECT *
        FROM Chatroom
        `)
    .all();

    res.json(chatrooms);

});
app.get("/api/messages", (_req, res) => {

    const messages = db
    .prepare(`
        SELECT *
        FROM Message
        `)
    .all();

    res.json(messages);

});
app.get("/api/sessions", (_req, res) => {

    const sessions = db
    .prepare(`
        SELECT *
        FROM Session
        `)
    .all();

    res.json(sessions);

});
/*
=========================================================================
---LOGIN_ROUTE---
=========================================================================
*/
app.post('/login', async (req, res) => {

    const username : string = String(req.body?.username ?? '');
    const password : string = String(req.body?.password ?? '');

    let token : string;
    try {
        token = await log_in(username, password);
    }
    catch {
        //same answer for unknown user and wrong password
        res.status(401).json({ error : 'Incorrect username or password.' });
        return;
    }

    res.cookie('remember_me', token, COOKIE_OPTIONS);

    /*  
        unfortunately setting maxAge to Number.MAX_VALUE breaks stuff 
        because it tries adding the current time to the max value
        so unfortunately we can't have the app remember you for
        ~1e308 milliseconds (truly unfortunate)
    */

    res.json('Successfully logged in!') //yay
});
/*
=========================================================================
---SOCKET_AUTHENTICATION---
=========================================================================
*/
io.use((socket, next) => {
    const cookie_header : string | undefined = socket.handshake.headers.cookie;

    if(!cookie_header){
        return next(new Error('Authentication required'));
    }

    const remember_cookie : string | undefined = cookie_header
        .split(';')
        .map(cookie => cookie.trim())
        .find(cookie => cookie.startsWith('remember_me='));

    if(!remember_cookie){
        return next(new Error('Authentication required'));
    }

    const token : string = decodeURIComponent(
        remember_cookie.slice('remember_me='.length)
    );

    const user_id : number | null = authenticate_session(token);

    if(user_id === null){
        return next(new Error('Invalid session'));
    }

    socket.data.user_id = user_id;

    next();
});
/*
=========================================================================
---SOCKET_ROUTE---
=========================================================================
*/
io.on('connection', (socket) => {

    //Test connection message
    console.log(`${socket.id} says hi`);
    
    socket.join(`user:${socket.data.user_id}`);
    join_user_chatrooms(socket);

    message_listeners(socket);
    chatroom_listeners(socket);



    socket.on('disconnect', (reason) => {
        
        console.log(`${socket.id} left because ${reason}`);

    });
});
/*
=========================================================================
---SERVER_STATISTICS---
=========================================================================
*/
//the numbers are collected in realtime.ts and pushed once a second
setInterval(broadcast_stats, 1000);
