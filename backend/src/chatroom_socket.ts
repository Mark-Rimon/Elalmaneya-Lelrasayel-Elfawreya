import { prepSQL } from './handleSQL.js';
import { Socket } from 'socket.io';

export function join_user_chatrooms(
    socket : Socket
)            : void
{
    const user_id : number = socket.data.user_id;

    const chatrooms_statement = prepSQL('get_user_chatrooms.sql');
    const user_chatrooms = chatrooms_statement.all({user_id}) as { chatroom_id : number }[];

    user_chatrooms.forEach(chatroom => {
        socket.join(`chatroom:${chatroom.chatroom_id}`);
    });
}