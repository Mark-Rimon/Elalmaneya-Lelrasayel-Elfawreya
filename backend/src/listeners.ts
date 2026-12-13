/*
==========================================================================
---IMPORTS---
==========================================================================
*/
import { Socket                } from "socket.io";
import { edit_message
       , send_message
       , delete_message
       , check_message_recency } from './message_functionality.js';
import { create_chatroom
       , add_chatroom_member
       , set_chatroom_admin
       , edit_chatroom
       , delete_chatroom       } from './chatroom_functionality.js'
/*
==========================================================================
---MESSAGE_LISTENERS---
==========================================================================
*/
export function message_listeners(socket : Socket){ 

    socket.on('send_message', (data) => {
        try {
            send_message({
                sender_id   : socket.data.user_id,
                chatroom_id : data.chatroom_id,
                client_id   : data.client_id,
                content     : data.content
            });
        }
        catch (error) {
            console.error('Failed to send message:', error);
        }
    });

    socket.on('edit_message', (data) => {
        edit_message({
            message_id  : data.message_id
        ,   new_content : data.new_content
        });
    });

    socket.on('delete_message', (data) => {
        delete_message({
            message_id : data.message_id
        });
    });

    socket.on('check_message_recency', (data) =>{
        check_message_recency({
            message_id : data.message_id
        ,   hours      : data.hours
        })
    });
};
/*
==========================================================================
---CHATROOM_LISTENERS---
==========================================================================
*/
export function chatroom_listeners(socket : Socket) {
    
    socket.on('create_chatroom', (data) =>{
        create_chatroom({
            creator_username : data.creator_username
        ,   name             : data.name
        ,   bio              : data.bio 
        }
        ,   data.token    
        );
    });
    
    
    socket.on('add_chatroom_member', (data) =>{
        add_chatroom_member(
            data.requester_username
        ,   data.token
        ,   data.chatroom_id
        ,   data.member_username
        );
    });
    
    
    socket.on('set_chatroom_admin', (data) =>{
        set_chatroom_admin(
            data.requester_username
        ,   data.token
        ,   data.chatroom_id
        ,   data.member_username
        ,   data.admin_permission
        )
    });
    
    
    socket.on('edit_chatroom', (data) =>{
        edit_chatroom(
            data.requester_username
        ,   data.token
        ,   data.chatroom_id
        ,   data.changes
        )
    });
    
    
    socket.on('delete_chatroom', (data) =>{
        delete_chatroom(
            data.requester_username
        ,   data.token
        ,   data.chatroom_id
        )
    });
};