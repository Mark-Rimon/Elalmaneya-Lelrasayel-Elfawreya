import { io 
       , db
       , app
       , server
       , PORT          
       , local_ip
       , print_network_addresses } from './definition.js';
//import { readSQL                 } from './handleSQL.js'; //this import will sit unused until we decide to nuke the database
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

//update schema if something's new
//db.exec(readSQL('drop.sql'));
//db.exec(readSQL('schema.sql'));

/*
=========================================================================
---MIDDLEWARE---
=========================================================================
*/
app.get("/", (_req, res) => {
  res.json({ message: 'Server Metrics Should be added here soon'});
}); //TODO: Add server metrics here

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
    //TODO: Wrap this in a try/catch later
    
    const username : string = req.body.username;
    const password : string = req.body.password;

    const token = await log_in(username, password);

    res.cookie('remember_me', token, {
        httpOnly : true
    ,   maxAge   : (1000 * 3600 * 24 * 365 * 1) //swap the 1 with how many years you want it to remember you 
    ,   secure   : false //for now
    ,   sameSite : 'lax'
    });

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
setInterval(() => {

    const sockets = io.of('/').sockets;
    const memory = process.memoryUsage();

    const connected_user_ids = new Set(
        [...sockets.values()].map(socket => socket.data.user_id)
    );

    io.emit('server_stats', {
        connected_sockets : sockets.size,
        connected_users   : connected_user_ids.size,

        uptime_seconds : Math.floor(process.uptime()),

        memory_usage_mb : {
            rss       : Number((memory.rss / 1024 ** 2).toFixed(2)),
            heap_used : Number((memory.heapUsed / 1024 ** 2).toFixed(2)),
            heap_total: Number((memory.heapTotal / 1024 ** 2).toFixed(2))
        },

        timestamp : new Date().toISOString()
    });

}, 1000);