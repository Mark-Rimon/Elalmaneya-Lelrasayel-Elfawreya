/*
===========================================================================
---------------------------MESSAGE_FUNCTIONALITY---------------------------

This file contains all the functions needed to send, check, edit and
delete messages in the database down to simple functions

===========================================================================

USAGE:
------
If the file is in the same local directory as your
add this import line at the beginning of your file

import { send_message, check_message_recency, edit_message, delete_message } from './message_functionality.js';

otherwise swap out the file location parameter

NOTE: none of these functions are asynchronous, they run immediately
and report problems by throwing errors, so wrap calls in try/catch

===========================================================================
DOCUMENTATION
===========================================================================

Exported Functions:
-------------------

send_message:

    SUMMARY:

        takes an object containing the sender's user id, the chatroom id
        and the message content
        checks that the sender is a member of the chatroom
        then saves the message and links it to the chatroom
        the message and the link are saved together, if one fails neither is saved

    INPUT:
    (
        {
            sender_id   : number
            //the user id of whoever is sending the message
            //it cannot be 0 or missing

        ,   chatroom_id : number
            //the id of the chatroom the message is sent to
            //it cannot be 0 or missing

        ,   content     : string
            //the text of the message
            //it cannot be empty
            //it is NOT trimmed, so a message of only spaces is accepted
        }
    )

    OUTPUT:
        nothing (void)
        //the new message's id is NOT returned

    EXAMPLE:

        send_message({ sender_id: 2, chatroom_id: 1, content: 'hello world!' })

    This saves 'hello world!' as a message from user 2 in chatroom 1

    EXPECTED ERROR:

        send_message({ sender_id: 2, chatroom_id: 1, content: '' })

    REASON: Invalid parameters (an id is 0/missing or the content is empty)

    EXPECTED ERROR2:

        send_message({ sender_id: 7, chatroom_id: 1, content: 'hello?' })

    REASON: Sender is not a member of the chatroom (assuming user 7 never joined chatroom 1)

check_message_recency:

    SUMMARY:

        takes an object containing a message id and an optional number of hours
        and checks whether the message was sent within that many hours
        this is what decides if a message is still old enough to be locked

    INPUT:
    (
        {
            message_id : number
            //the id of the message to check

        ,   hours      : number
            //how many hours back still counts as recent
            //this field is optional and defaults to 1
            //and can be omitted
        }
    )

    OUTPUT:
        is_recent : boolean
        //true if the message was sent within the last [hours] hours
        //false if it is older than that
        //false if the message's saved time is in the future

    EXAMPLE:

        check_message_recency({ message_id: 14 })

    This is true if message 14 was sent in the last hour, false otherwise

    EXAMPLE2:

        check_message_recency({ message_id: 14, hours: 24 })

    This is true if message 14 was sent in the last 24 hours

    EXPECTED ERROR:

        check_message_recency({ message_id: 99999 })

    REASON: Message not found (assuming no message has the id 99999)

edit_message:

    SUMMARY:

        takes an object containing a message id and the new content
        replaces the message's content with the new content
        a message can only be edited within 1 hour of being sent
        NOTE: this function does NOT check who is editing the message
        making sure the editor is the original sender is the caller's job

    INPUT:
    (
        {
            message_id  : number
            //the id of the message to edit

        ,   new_content : string
            //the text that replaces the old content
            //it is NOT checked or trimmed, an empty string is accepted
        }
    )

    OUTPUT:
        nothing (void)

    EXAMPLE:

        edit_message({ message_id: 14, new_content: 'hello world, fixed typo' })

    This changes the content of message 14 (if it was sent within the last hour)

    EXPECTED ERROR:

        edit_message({ message_id: 14, new_content: 'too late' })

    REASON: Message cannot be edited (message 14 was sent more than 1 hour ago)

    EXPECTED ERROR2:

        edit_message({ message_id: 99999, new_content: 'ghost message' })

    REASON: Message not found

delete_message:

    SUMMARY:

        takes an object containing a message id and deletes that message
        from the database
        a message can only be deleted within 1 hour of being sent
        delete_message is permanent!
        NOTE: this function does NOT check who is deleting the message
        making sure the deleter is the original sender is the caller's job

    INPUT:
    (
        {
            message_id : number
            //the id of the message to delete
        }
    )

    OUTPUT:
        nothing (void)

    EXAMPLE:

        delete_message({ message_id: 14 })

    This deletes message 14 (if it was sent within the last hour)

    EXPECTED ERROR:

        delete_message({ message_id: 14 })

    REASON: Message cannot be deleted (message 14 was sent more than 1 hour ago)

    EXPECTED ERROR2:

        delete_message({ message_id: 99999 })

    REASON: Message not found
*/
/*
==========================================================================
---IMPORTS---
==========================================================================
*/
import { db             } from './definition.js';
import { prepSQL        } from './handleSQL.js';
import { MessageDetails } from './interfaces.js';

/*
==========================================================================
---DATABASE TRANSACTIONS---
==========================================================================
*/

type SendMessageResult = {
    message : MessageDetails,
    created : boolean
};

//Define the message in message table then add it to exchange table
const createMessage = db.transaction((
    chatroom_id : number,
    sender_id   : number,
    client_id   : string,
    content     : string
): SendMessageResult => {

    const membership = prepSQL('check_chatroom_membership.sql').get({
        chatroom_id : chatroom_id,
        member_id   : sender_id
    });

    if (!membership) {
        throw new Error('Sender is not a member of the chatroom');
    }

    const existing_message = prepSQL('get_message_id_by_client_id.sql').get({
        sender_id : sender_id,
        client_id : client_id
    }) as { message_id: number } | undefined;
    
    if (existing_message) {
        const saved_message = prepSQL('get_message_details.sql').get({
            message_id : existing_message.message_id
        }) as MessageDetails | undefined;
    
        if (!saved_message) {
            throw new Error('Failed to retrieve existing message');
        }
    
        return {
            message : saved_message,
            created : false
        };
    }

    const message = prepSQL('create_message.sql').run({
        message_sender_id : sender_id,
        message_client_id : client_id,
        message_content   : content
    });

    const message_id = Number(message.lastInsertRowid);

    prepSQL('exchange_message.sql').run({
        message_id  : message_id,
        chatroom_id : chatroom_id
    });

    const saved_message = prepSQL('get_message_details.sql').get({
        message_id : message_id
    }) as MessageDetails | undefined;

    if (!saved_message) {
        throw new Error('Failed to retrieve saved message');
    }

    return {
        message : saved_message,
        created : true
    };;
});

//Edit the message content in the message table
const edit = db.transaction((message_id, new_content) => {
        if (!check_message_recency({message_id})) {
            throw new Error('Message cannot be edited.');
        }

        prepSQL('edit_message.sql').run({
            message_id,
            content: new_content
        });
});

//Delete the message from the message table and the exchange table
const del = db.transaction((message_id) => {
        if (!check_message_recency({message_id})) {
            throw new Error('Message cannot be deleted.');
        }

        prepSQL('delete_message.sql').run({
            message_id
        });
});


/*
==========================================================================
---SEND_MESSAGE---
==========================================================================
*/

export function send_message(
    {sender_id, chatroom_id, client_id, content}:
    {
        sender_id   : number,
        chatroom_id : number,
        client_id   : string,
        content     : string
    }): SendMessageResult {

    if (!sender_id || !chatroom_id || !client_id || !content) {
        throw new Error('Invalid parameters');
    }

    return createMessage(chatroom_id, sender_id, client_id, content);
}
/*
==========================================================================
---CHECK_MESSAGE_RECENCY---
==========================================================================
*/
export function check_message_recency(
    {message_id, hours = 1}:
    {
        message_id: number, 
        hours?: number 
    }): boolean {

    const message = prepSQL('get_message_datetime.sql').get({ message_id }) as
        { exchange_time: string; exchange_date: string } | undefined;

    if (!message) {
        throw new Error('Message not found');
    }

    const { exchange_time, exchange_date } = message;

    // Timezone is parsed in UTC so we can correctly compare the message time with the current time in UTC
    const message_date_time = new Date(`${exchange_date}T${exchange_time}Z`).getTime(); // the 'Z' makes the date parse in UTC

    const current_time = Date.now();
    //check if the message is within the last [hours] hour(s) :)
    const cutoff_time = current_time - hours * 60 * 60 * 1000;
    
    // returns true if the message is within the accepted time frame, false otherwise
    return (message_date_time > cutoff_time) && (message_date_time <= current_time);
}
/*
==========================================================================
---EDIT_MESSAGE---
==========================================================================
*/
export function edit_message(
    {message_id, new_content}:
    {
        message_id: number,
        new_content: string
    }): void {

   edit(message_id, new_content);
}
/*
==========================================================================
---DELETE_MESSAGE---
==========================================================================
*/
export function delete_message(
    {message_id}:
    { 
        message_id: number 
    }): void {

   del(message_id);
}
