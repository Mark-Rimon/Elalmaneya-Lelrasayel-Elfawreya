/*
===========================================================================
--------------------------CHATROOM_FUNCTIONALITY---------------------------

This file contains all the functions needed to create, edit, delete and
manage the members of chatrooms in the database down to simple functions

===========================================================================

USAGE:
------
If the file is in the same local directory as your
add this import line at the beginning of your file

import { create_chatroom, add_chatroom_member, set_chatroom_admin, edit_chatroom, delete_chatroom } from './chatroom_functionality.js';

otherwise swap out the file location parameter

NOTE: none of these functions are asynchronous, they run immediately
and report problems by throwing errors, so wrap calls in try/catch

NOTE2: every function takes the requester's username and their session token
the token is the one given out when the user logs in
the username is trimmed and turned to lower-case automatically
if the token does not belong to that user the function throws "Invalid session"
and nothing is changed

===========================================================================
DOCUMENTATION
===========================================================================

Exported Functions:
-------------------

create_chatroom:

    SUMMARY:

        takes the creator's username in an object with an optional name and bio
        and the creator's session token
        creates the chatroom and makes the creator its first member
        with admin permission, and records them as the chatroom's creator
        the chatroom, creator record and membership are saved together
        if one fails none of them are saved

    INPUT:
    (
        chatroom_info : {
            creator_username : string
            //the username of the user creating the chatroom
            //this field is mandatory

            name : string
            //the chatroom's name, trimmed automatically
            //this field is optional and can be omitted
            //if omitted the name is 'New Chatroom'
            //if given it cannot be empty (or only spaces)

            bio : string
            //a short description of the chatroom, trimmed automatically
            //this field is optional and can be omitted
            //an empty bio is saved as null
        }

    ,   token : string
        //the creator's session token
    )

    OUTPUT:
        chatroom_id : number
        //the new chatroom's assigned id

    EXAMPLE:

        create_chatroom({
            creator_username: 'mark-rimon'
            name: 'Networks Project'
            bio: 'team chat'
        }, token)

    This creates a chatroom called 'Networks Project'
    with mark-rimon as its creator and first admin member

    EXAMPLE2:

        create_chatroom({ creator_username: 'mark-rimon' }, token)

    This creates a chatroom named 'New Chatroom' with a null bio

    EXPECTED ERROR:

        create_chatroom({ creator_username: 'mark-rimon', name: '   ' }, token)

    REASON: Chatroom name cannot be empty

    EXPECTED ERROR2:

        create_chatroom({ creator_username: 'mark-rimon' }, 'wrong_token')

    REASON: Invalid session

    EXPECTED ERROR3:

        create_chatroom({ creator_username: 'nobody-here' }, token)

    REASON: Account not found

add_chatroom_member:

    SUMMARY:

        takes the requester's username and token, a chatroom id
        and the username of the user to add
        adds that user to the chatroom as a normal member (no admin permission)
        any member of the chatroom can add people, not only admins

    INPUT:
    (
        requester_username : string
        //the username of the member adding someone

    ,   token              : string
        //the requester's session token

    ,   chatroom_id        : number
        //the id of the chatroom to add the user to
        //it must be a positive whole number

    ,   member_username    : string
        //the username of the user being added
        //trimmed and turned to lower-case automatically
    )

    OUTPUT:
        nothing (void)

    EXAMPLE:

        add_chatroom_member('mark-rimon', token, 1, 'mohamed-ayoub')

    This adds mohamed-ayoub to chatroom 1 with admin permission 0

    EXPECTED ERROR:

        add_chatroom_member('mark-rimon', token, 1, 'mohamed-ayoub')

    REASON: User is already a chatroom member (if he was added before)

    EXPECTED ERROR2:

        add_chatroom_member('mark-rimon', token, 99999, 'mohamed-ayoub')

    REASON: Chatroom does not exist

    EXPECTED ERROR3:

        add_chatroom_member('basel-hatem', token, 1, 'mohamed-ayoub')

    REASON: Only chatroom members can add members (assuming basel-hatem is not in chatroom 1)

    EXPECTED ERROR4:

        add_chatroom_member('mark-rimon', token, 1, 'nobody-here')

    REASON: Account not found (the user being added doesn't exist)

    EXPECTED ERROR5:

        add_chatroom_member('mark-rimon', token, -3, 'mohamed-ayoub')

    REASON: Invalid chatroom ID

set_chatroom_admin:

    SUMMARY:

        takes the requester's username and token, a chatroom id
        the username of a member and an admin permission of 0 or 1
        gives that member admin permission (1) or takes it away (0)
        ONLY the chatroom's creator can do this
        the member must already be in the chatroom

    INPUT:
    (
        requester_username : string
        //the username of the chatroom's creator

    ,   token              : string
        //the requester's session token

    ,   chatroom_id        : number
        //the id of the chatroom, a positive whole number

    ,   member_username    : string
        //the username of the member whose permission is changing

    ,   admin_permission   : number
        //1 to make the member an admin
        //0 to make them a normal member
        //any other number is rejected
    )

    OUTPUT:
        nothing (void)

    EXAMPLE:

        set_chatroom_admin('mark-rimon', token, 1, 'mohamed-ayoub', 1)

    This makes mohamed-ayoub an admin of chatroom 1

    EXPECTED ERROR:

        set_chatroom_admin('mohamed-ayoub', token, 1, 'basel-hatem', 1)

    REASON: Only the chatroom creator can change admin permissions

    EXPECTED ERROR2:

        set_chatroom_admin('mark-rimon', token, 1, 'basel-hatem', 2)

    REASON: Admin permission must be 0 or 1

    EXPECTED ERROR3:

        set_chatroom_admin('mark-rimon', token, 1, 'omar-shehata', 1)

    REASON: User must be a chatroom member before changing permissions

edit_chatroom:

    SUMMARY:

        takes the requester's username and token, a chatroom id
        and an object with a new name and/or a new bio
        changes only the fields that are given
        the creator or any admin of the chatroom can do this

    INPUT:
    (
        requester_username : string
        //the username of the creator or an admin of the chatroom

    ,   token              : string
        //the requester's session token

    ,   chatroom_id        : number
        //the id of the chatroom, a positive whole number

    ,   changes : {
            name : string
            //the new name, trimmed automatically
            //this field is optional and can be omitted
            //it cannot be empty (or only spaces)

            bio : string
            //the new bio, trimmed automatically
            //this field is optional and can be omitted
            //an empty string clears the bio (it becomes null)
        }
        //at least one of name and bio must be given
    )

    OUTPUT:
        nothing (void)

    EXAMPLE:

        edit_chatroom('mark-rimon', token, 1, { name: 'Networks Final' })

    This renames chatroom 1, its bio is left untouched

    EXAMPLE2:

        edit_chatroom('mark-rimon', token, 1, { bio: '' })

    This clears the bio of chatroom 1, its name is left untouched

    EXPECTED ERROR:

        edit_chatroom('mark-rimon', token, 1, {})

    REASON: At least one chatroom field must be provided

    EXPECTED ERROR2:

        edit_chatroom('basel-hatem', token, 1, { name: 'Mine now' })

    REASON: Only the creator or a chatroom admin can edit the chatroom

    EXPECTED ERROR3:

        edit_chatroom('mark-rimon', token, 1, { name: '   ' })

    REASON: Chatroom name cannot be empty

delete_chatroom:

    SUMMARY:

        takes the requester's username and token and a chatroom id
        deletes the chatroom and all of its messages from the database
        ONLY the chatroom's creator can do this
        delete_chatroom is permanent!
        asking the user "are you sure?" is the caller's job

    INPUT:
    (
        requester_username : string
        //the username of the chatroom's creator

    ,   token              : string
        //the requester's session token

    ,   chatroom_id        : number
        //the id of the chatroom to delete, a positive whole number
    )

    OUTPUT:
        nothing (void)

    EXAMPLE:

        delete_chatroom('mark-rimon', token, 1)

    This deletes chatroom 1 and every message sent in it

    EXPECTED ERROR:

        delete_chatroom('mohamed-ayoub', token, 1)

    REASON: Only the chatroom creator can delete the chatroom

    EXPECTED ERROR2:

        delete_chatroom('mark-rimon', token, 99999)

    REASON: Chatroom does not exist
*/
/*
=========================================================================
---IMPORTS---
=========================================================================
*/
import { select_account
       , authenticate_session } from './authentication.js'
import { NewChatroom          } from './interfaces.js';
import { prepSQL              } from './handleSQL.js';
import { db                   } from './definition.js'
/*
==========================================================================
---HELPER_FUNCTIONS---
==========================================================================
*/
function get_authenticated_user_id(username: string, token: string): number {
    const normalized_username = username.trim().toLowerCase();

    if (!normalized_username || !token) {
        throw new Error('Username and session token are required');
    }

    const user_id = select_account(normalized_username).user_id;
    const authenticated_user_id = authenticate_session(token);

    if (authenticated_user_id !== user_id) {
        throw new Error('Invalid session');
    }

    return user_id;
}

function check_valid_chatroom_id(chatroom_id: number): void {
    if (!Number.isSafeInteger(chatroom_id) || chatroom_id <= 0) {
        throw new Error('Invalid chatroom ID');
    }
}

function check_chatroom_exists(chatroom_id: number): void {
    const chatroom = prepSQL('check_chatroom.sql').get({ chatroom_id });
    if (!chatroom) {
        throw new Error('Chatroom does not exist');
    }
}

function is_chatroom_creator(chatroom_id: number, user_id: number): boolean {
    return Boolean(prepSQL('check_chatroom_creator.sql').get({ chatroom_id, user_id }));
}

function get_member_permission(chatroom_id: number, member_id: number): number | undefined {
    const member = prepSQL('get_chatroom_member_permission.sql').get({
        chatroom_id,
        member_id
    }) as { admin_permission: number } | undefined;

    return member?.admin_permission;
}
/*
=========================================================================
---CREATE_CHATROOM---
=========================================================================
*/


export function create_chatroom(
    chatroom_info: Pick<NewChatroom, 'creator_username'> & Partial<Omit<NewChatroom, 'creator_username'>>,
    token: string
)   : number 
{
    const creator_id = get_authenticated_user_id(chatroom_info.creator_username, token);
    const name = chatroom_info.name === undefined ? 'New Chatroom' : chatroom_info.name.trim();

    if (!name) {
        throw new Error('Chatroom name cannot be empty');
    }

    const bio = chatroom_info.bio?.trim() || null;

    const create_chatroom_transaction = db.transaction(() => {
        const chatroom = prepSQL('create_chatroom.sql').run({ name, bio });
        const chatroom_id = Number(chatroom.lastInsertRowid);

        prepSQL('record_created_chatroom.sql').run({ chatroom_id, creator_id });
        prepSQL('add_chatroom_member.sql').run({
            chatroom_id,
            member_id: creator_id,
            admin_permission: 1
        });

        return chatroom_id;
    });

    return create_chatroom_transaction();
};


/*
=========================================================================
---ADD_CHATROOM_MEMBER---
=========================================================================
*/

export function add_chatroom_member(
    requester_username: string,
    token: string,
    chatroom_id: number,
    member_username: string
)   : number 
{
    const requester_id = get_authenticated_user_id(requester_username, token);
    const member_id = select_account(member_username.trim().toLowerCase()).user_id;
    check_valid_chatroom_id(chatroom_id);

    const add_member_transaction = db.transaction(() => {
        check_chatroom_exists(chatroom_id);

        if (get_member_permission(chatroom_id, requester_id) === undefined) {
            throw new Error('Only chatroom members can add members');
        }

        if (get_member_permission(chatroom_id, member_id) !== undefined) {
            throw new Error('User is already a chatroom member');
        }

        prepSQL('add_chatroom_member.sql').run({
            chatroom_id,
            member_id,
            admin_permission: 0
        });


    });

    add_member_transaction();
    return member_id;
}

/*
=========================================================================
---SET_CHATROOM_ADMIN---
=========================================================================
*/

export function set_chatroom_admin(
    requester_username: string,
    token: string,
    chatroom_id: number,
    member_username: string,
    admin_permission: number
)   : void
{
    const requester_id = get_authenticated_user_id(requester_username, token);
    const member_id = select_account(member_username.trim().toLowerCase()).user_id;
    check_valid_chatroom_id(chatroom_id);

    if (admin_permission !== 0 && admin_permission !== 1) {
        throw new Error('Admin permission must be 0 or 1');
    }

    const set_admin_transaction = db.transaction(() => {
        check_chatroom_exists(chatroom_id);

        if (!is_chatroom_creator(chatroom_id, requester_id)) {
            throw new Error('Only the chatroom creator can change admin permissions');
        }

        if (get_member_permission(chatroom_id, member_id) === undefined) {
            throw new Error('User must be a chatroom member before changing permissions');
        }

        prepSQL('set_chatroom_admin.sql').run({
            chatroom_id,
            member_id,
            admin_permission
        });
    });

    set_admin_transaction();
}

/*
=========================================================================
---EDIT_CHATROOM---
=========================================================================
*/

export function edit_chatroom(
    requester_username: string,
    token: string,
    chatroom_id: number,
    changes: Partial<Pick<NewChatroom, 'name' | 'bio'>>
)   : void 
{
    const requester_id = get_authenticated_user_id(requester_username, token);
    check_valid_chatroom_id(chatroom_id);

    const update_name = changes.name !== undefined;
    const update_bio = changes.bio !== undefined;
    if (!update_name && !update_bio) {
        throw new Error('At least one chatroom field must be provided');
    }

    const name = changes.name?.trim() ?? null;
    if (update_name && !name) {
        throw new Error('Chatroom name cannot be empty');
    }

    const bio = update_bio ? changes.bio?.trim() || null : null;

    const edit_chatroom_transaction = db.transaction(() => {
        check_chatroom_exists(chatroom_id);

        const is_creator = is_chatroom_creator(chatroom_id, requester_id);
        const is_admin = get_member_permission(chatroom_id, requester_id) === 1;
        if (!is_creator && !is_admin) {
            throw new Error('Only the creator or a chatroom admin can edit the chatroom');
        }

        prepSQL('edit_chatroom.sql').run({
            chatroom_id,
            name,
            bio,
            update_name: update_name ? 1 : 0,
            update_bio: update_bio ? 1 : 0
        });
    });

    edit_chatroom_transaction();
}


/*
=========================================================================
---DELETE_CHATROOM---
=========================================================================
*/

export function delete_chatroom(
    requester_username: string,
    token: string,
    chatroom_id: number
)   : void 
{
    const requester_id = get_authenticated_user_id(requester_username, token);
    check_valid_chatroom_id(chatroom_id);

    const delete_chatroom_transaction = db.transaction(() => {
        check_chatroom_exists(chatroom_id);

        if (!is_chatroom_creator(chatroom_id, requester_id)) {
            throw new Error('Only the chatroom creator can delete the chatroom');
        }

        prepSQL('delete_chatroom_messages.sql').run({ chatroom_id });
        prepSQL('delete_chatroom.sql').run({ chatroom_id });
    });

    delete_chatroom_transaction();
}
