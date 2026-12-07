/*
==========================================================================
---IMPORTS---
==========================================================================
*/
import { io           } from "./definition.js";
import { Socket       } from "socket.io";
import { send_message } from './message_functionality.js';
/*
==========================================================================
---MESSAGE_LISTENERS---
==========================================================================
*/
export function message_listeners(socket : Socket){ 

    socket.on('send_message', (data) => {
        console.log('I SENT A MESSAGE!!!');
        
        send_message(
            data.sender_id
        ,   data.chatroom_id
        ,   data.content
        );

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