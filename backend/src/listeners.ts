/*
==========================================================================
---IMPORTS---
==========================================================================
*/
import type { Socket           } from "socket.io";
import { edit_message
       , send_message
       , delete_message
       , check_message_recency } from './message_functionality.js';
import { create_chatroom
       , add_chatroom_member
       , set_chatroom_admin
       , edit_chatroom
       , delete_chatroom       } from './chatroom_functionality.js'
import type { MessageDetails   } from './interfaces.js';
import { io                    } from './definition.js';
import { deliver_message, send_to_user } from './realtime.js';
import { prepSQL               } from './handleSQL.js';
/*
==========================================================================
---TYPES---
==========================================================================
*/

type SendMessageResponse =
    | {
        ok      : true,
        message : MessageDetails,
        created : boolean
    }
    | {
        ok    : false,
        error : string
    };

/*
==========================================================================
---SAFETY---
==========================================================================
*/
//an error thrown inside a socket handler would stop the whole server,
//so bad input from one client is caught and only logged
function safely(event : string, action : () => void) : void {
    try {
        action();
    }
    catch (error) {
        console.error(`${event} failed:`, error instanceof Error ? error.message : error);
    }
}

//only the person who sent a message may edit or delete it
function check_sender(message_id : number, user_id : number) : void {
    const message = prepSQL('get_message_details.sql').get({ message_id }) as MessageDetails | undefined;
    if (!message || message.sender_id !== user_id) {
        throw new Error('Not your message');
    }
}

/*
==========================================================================
---MESSAGE_LISTENERS---
==========================================================================
*/
export function message_listeners(socket : Socket){ 

    socket.on('send_message', (
        data: {
            chatroom_id : number,
            client_id   : string,
            content     : string
        },
        acknowledge?: (response: SendMessageResponse) => void
    ) => {
    
        let result: ReturnType<typeof send_message>;
    
        try {
            result = send_message({
                sender_id   : socket.data.user_id,
                chatroom_id : data.chatroom_id,
                client_id   : data.client_id,
                content     : data.content
            });
        }
        catch (error) {
            console.error('Failed to send message:', error);
    
            acknowledge?.({
                ok    : false,
                error : error instanceof Error
                    ? error.message
                    : 'An unknown error occurred'
            });
    
            return;
        }
    
        if (result.created) {
            try {
                //reaches both Socket.IO and SSE members of the chatroom
                deliver_message(result.message, socket);
            }
            catch (error) {
                console.error('Failed to broadcast new message:', error);
            }
        }
    
        acknowledge?.({
            ok      : true,
            message : result.message,
            created : result.created
        });
    });

    socket.on('edit_message', (data) => safely('edit_message', () => {
        check_sender(data.message_id, socket.data.user_id);
        edit_message({
            message_id  : data.message_id
        ,   new_content : data.new_content
        });
    }));

    socket.on('delete_message', (data) => safely('delete_message', () => {
        check_sender(data.message_id, socket.data.user_id);
        delete_message({
            message_id : data.message_id
        });
    }));

    socket.on('check_message_recency', (data) => safely('check_message_recency', () => {
        check_message_recency({
            message_id : data.message_id
        ,   hours      : data.hours
        })
    }));
};
/*
==========================================================================
---CHATROOM_LISTENERS---
==========================================================================
*/
export function chatroom_listeners(socket : Socket) {
    
    socket.on('create_chatroom', (data) => safely('create_chatroom', () => {
        create_chatroom({
            creator_username : data.creator_username
        ,   name             : data.name
        ,   bio              : data.bio 
        }
        ,   data.token    
        );
    }));
    
    
    socket.on('add_chatroom_member', (data) => {
        try {
            const member_id = add_chatroom_member(
                data.requester_username,
                data.token,
                data.chatroom_id,
                data.member_username
            );
    
            const user_room = `user:${member_id}`;
            const chatroom_room = `chatroom:${data.chatroom_id}`;
    
            // Join every connected socket belonging to the new member
            io.in(user_room).socketsJoin(chatroom_room);
    
            // Notify every connected socket belonging to the new member
            send_to_user(member_id, 'chatroom_added', {
                chatroom_id: data.chatroom_id
            });
        }
        catch (error) {
            console.error('Failed to add chatroom member:', error);
        }
    });
    
    
    socket.on('set_chatroom_admin', (data) => safely('set_chatroom_admin', () => {
        set_chatroom_admin(
            data.requester_username
        ,   data.token
        ,   data.chatroom_id
        ,   data.member_username
        ,   data.admin_permission
        )
    }));
    
    
    socket.on('edit_chatroom', (data) => safely('edit_chatroom', () => {
        edit_chatroom(
            data.requester_username
        ,   data.token
        ,   data.chatroom_id
        ,   data.changes
        )
    }));
    
    
    socket.on('delete_chatroom', (data) => safely('delete_chatroom', () => {
        delete_chatroom(
            data.requester_username
        ,   data.token
        ,   data.chatroom_id
        )
    }));
};