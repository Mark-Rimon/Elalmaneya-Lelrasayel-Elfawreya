import { create_chatroom } from './chatroom_functionality.js';
import { io 
       , db
       , app
       , server
       , PORT          
       , local_ip
       , print_network_addresses } from './definition.js';
import { readSQL                 } from './handleSQL.js';
import { message_listeners
       , chatroom_listeners      } from './listeners.js';
import { register_new_user       } from './user_functionality.js';
import { log_in                  } from './session_control.js';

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
---TESTING_SECTION---
=========================================================================
*/
app.get("/", (_req, res) => {
  res.json({ message: 'Hello World!'});
});
/*
register_new_user({
    username: 'mark-rimon'
,   password: 'Mark_12345'
,   nickname: 'Mark'
});
*/
/*
const test_token : string = await log_in(
    'mark-rimon'
,   'Mark_12345'
);

create_chatroom({
    creator_username : 'mark-rimon'
,   name             : 'best chatroom ever!!!'
}
, test_token   
);
*/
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
---SOCKET_TESTING---
=========================================================================
*/
io.on('connection', (socket) => {

    //Test connection message
    console.log(`${socket.id} says hi`);
    
    message_listeners(socket);
    chatroom_listeners(socket);

    socket.on('disconnect', (reason) => {
        
        
        console.log(`${socket.id} left because ${reason}`);
    });
});
