/*
==========================================================================
---IMPORTS---
==========================================================================
*/
import { io } from "./definition.js";
import { Socket } from "socket.io";
/*
==========================================================================
---MESSAGE_LISTENERS---
==========================================================================
*/
export function message_listeners(socket : Socket){ 

    socket.on('send_message', (data) => {
        
    });

    socket.on('edit_message', (data) => {

    });

    socket.on('delete_message', (data) => {

    });

    socket.on('check_message_recency', (data) =>{

    });
};
/*
==========================================================================
---CHATROOM_LISTENERS---
==========================================================================
*/
export function chatroom_listeners(socket : Socket) {
    
    socket.on('create_chatroom', (data) =>{
    
    });
    
    
    socket.on('add_chatroom_member', (data) =>{
        
    });
    
    
    socket.on('set_chatroom_admin', (data) =>{
        
    });
    
    
    socket.on('edit_chatroom', (data) =>{
        
    });
    
    
    socket.on('delete_chatroom', (data) =>{
        
    });
};