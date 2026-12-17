/*
=========================================================================
---HTTP_ROUTES---
The REST (HTTP + JSON) API used by the front end: accounts, chatrooms,
message history / sync, sending over HTTP, the SSE stream and statistics.
The work itself is done by the existing *_functionality.ts files.
=========================================================================
*/
import { Router } from 'express';
import type { Request, Response, CookieOptions } from 'express';
import { io } from './definition.js';
import { prepSQL } from './handleSQL.js';
import { authenticate_session } from './authentication.js';
import { log_out, log_all_out } from './session_control.js';
import { register_new_user, edit_user, change_password, delete_user } from './user_functionality.js';
import { create_chatroom, add_chatroom_member
       , edit_chatroom, delete_chatroom, set_chatroom_admin } from './chatroom_functionality.js';
import { send_message, edit_message, delete_message } from './message_functionality.js';
import { add_stream, close_streams, deliver_message, send_to_user, build_stats } from './realtime.js';
import type { User, MessageDetails } from './interfaces.js';

export const router = Router();

export const COOKIE_OPTIONS : CookieOptions = {
    httpOnly : true                        //page scripts cannot read the token
,   maxAge   : 1000 * 3600 * 24 * 365      //remembered for one year
,   secure   : false                       //plain HTTP on the local Wi-Fi
,   sameSite : 'lax'
};

type Session = { user_id : number, token : string, user : User };

class HttpError extends Error {
    constructor(public status : number, message : string) { super(message); }
}

export function read_token(cookie_header : string | undefined) : string | null {
    const cookie = cookie_header
        ?.split(';')
        .map(part => part.trim())
        .find(part => part.startsWith('remember_me='));

    return cookie ? decodeURIComponent(cookie.slice('remember_me='.length)) : null;
}

function get_user(user_id : number) : User {
    return prepSQL('get_user.sql').get({ user_id }) as User;
}

//who is making this request? answers 401 if not logged in
function require_session(req : Request) : Session {
    const token   = read_token(req.headers.cookie);
    const user_id = token ? authenticate_session(token) : null;

    if (!token || user_id === null) throw new HttpError(401, 'Please log in.');

    return { user_id, token, user : get_user(user_id) };
}

function require_member(chatroom_id : number, user_id : number) : void {
    if (!prepSQL('check_chatroom_membership.sql').get({ chatroom_id, member_id : user_id })) {
        throw new HttpError(403, 'You are not a member of this chatroom.');
    }
}

function get_messages(chatroom_id : number, after_id : number, max_rows : number) : MessageDetails[] {
    return prepSQL('get_chatroom_messages.sql')
        .all({ chatroom_id, after_id, max_rows }) as MessageDetails[];
}

//a chatroom as the front end shows it: details, members and the newest message
function room_view(chatroom_id : number) {
    const room = prepSQL('get_chatroom.sql').get({ chatroom_id }) as object;
    const members = prepSQL('get_chatroom_members.sql').all({ chatroom_id });
    const last = get_messages(chatroom_id, 0, 1)[0];

    return {
        ...room,
        members,
        last_message : last ? {
            ...last,
            sender_username : last.username,
            sender_nickname : last.nickname,
            sent_at         : `${last.exchange_date}T${last.exchange_time}Z`
        } : null
    };
}

//wraps a route so an error becomes a JSON answer instead of a crash
function handle(fn : (req : Request, res : Response) => unknown) {
    return async (req : Request, res : Response) => {
        try {
            await fn(req, res);
        }
        catch (error) {
            const message = error instanceof Error ? error.message : 'Unknown error';
            let status = error instanceof HttpError ? error.status : 400;
            if (message.includes('UNIQUE constraint failed: User.username')) {
                res.status(409).json({ error : 'That username is taken.' });
                return;
            }
            if (!(error instanceof HttpError)) console.error(`${req.method} ${req.path}:`, message);
            res.status(status).json({ error : message });
        }
    };
}

/*
---ACCOUNTS---
*/
router.post('/register', handle(async (req, res) => {
    const { username, password, nickname, bio } = req.body ?? {};
    if (!username || !password) throw new HttpError(400, 'Username and password are required.');

    let token : string;
    try {
        token = await register_new_user({ username, password, nickname, bio });
    }
    catch (error) {
        if (error instanceof Error && error.message === 'password too weak') {
            throw new HttpError(400, 'Password is too weak. Use 8+ characters with upper and lower case, numbers and symbols.');
        }
        throw error;
    }

    res.cookie('remember_me', token, COOKIE_OPTIONS);
    res.status(201).json({ ok : true });
}));

router.get('/api/me', handle((req, res) => {
    res.json(require_session(req).user);
}));

router.post('/logout', handle((req, res) => {
    const { user_id, token, user } = require_session(req);
    const all = Boolean(req.body?.all);

    if (all) {
        log_all_out(user.username, token);
        close_streams(user_id);
        io.in(`user:${user_id}`).disconnectSockets(true);
    }
    else {
        log_out(user.username, token);
        close_streams(user_id, token);
    }

    res.clearCookie('remember_me');
    res.json({ ok : true });
}));

router.patch('/api/me', handle(async (req, res) => {
    const { user_id, user } = require_session(req);
    const { username, nickname, bio, password } = req.body ?? {};

    await edit_user(user.username, String(password ?? ''), { username, nickname, bio });
    res.json(get_user(user_id));
}));

router.post('/api/me/password', handle(async (req, res) => {
    const { user } = require_session(req);
    const { old_password, new_password } = req.body ?? {};

    await change_password(user.username, String(old_password ?? ''), String(new_password ?? ''));
    res.json({ ok : true });
}));

router.delete('/api/me', handle(async (req, res) => {
    const { user_id, user } = require_session(req);
    await delete_user(user.username, String(req.body?.password ?? ''));
    close_streams(user_id);
    io.in(`user:${user_id}`).disconnectSockets(true);
    res.clearCookie('remember_me');
    res.json({ ok : true });
}));

router.get('/api/users/search', handle((req, res) => {
    const { user_id } = require_session(req);
    //escape % and _ so they are searched for literally
    const text = String(req.query.q ?? '').trim().replace(/[\\%_]/g, '\\$&');
    if (!text) { res.json([]); return; }

    const users = prepSQL('search_user.sql').all({ query : `%${text}%` }) as User[];
    res.json(users.filter(user => user.user_id !== user_id));
}));

/*
---CHATROOMS---
*/
router.get('/api/chatrooms/mine', handle((req, res) => {
    const { user_id } = require_session(req);
    const rooms = prepSQL('get_user_chatrooms.sql').all({ user_id }) as { chatroom_id : number }[];
    res.json(rooms.map(room => room_view(room.chatroom_id)));
}));

router.post('/api/chatrooms', handle((req, res) => {
    const { user_id, token, user } = require_session(req);

    const chatroom_id = create_chatroom({
        creator_username : user.username
    ,   name             : req.body?.name?.trim() || undefined
    ,   bio              : req.body?.bio
    }, token);

    //the creator's open sockets start receiving this room immediately
    io.in(`user:${user_id}`).socketsJoin(`chatroom:${chatroom_id}`);
    res.status(201).json(room_view(chatroom_id));
}));

router.post('/api/chatrooms/:id/members', handle((req, res) => {
    const { token, user } = require_session(req);
    const chatroom_id = Number(req.params.id);

    const member_id = add_chatroom_member(user.username, token, chatroom_id, String(req.body?.username ?? ''));

    io.in(`user:${member_id}`).socketsJoin(`chatroom:${chatroom_id}`);
    send_to_user(member_id, 'chatroom_added', room_view(chatroom_id));
    res.status(201).json({ ok : true });
}));

/*
---MESSAGES---
*/
router.get('/api/chatrooms/:id/messages', handle((req, res) => {
    const { user_id } = require_session(req);
    const chatroom_id = Number(req.params.id);
    require_member(chatroom_id, user_id);

    const after_id = Number(req.query.after_id) || 0;
    //first load: newest 200. Sync after being offline: everything that was missed.
    res.json(get_messages(chatroom_id, after_id, after_id ? -1 : 200));
}));

//sending over plain HTTP (the second application-layer protocol)
router.post('/api/chatrooms/:id/messages', handle((req, res) => {
    const { user_id } = require_session(req);
    const chatroom_id = Number(req.params.id);
    require_member(chatroom_id, user_id);

    const result = send_message({
        sender_id : user_id
    ,   chatroom_id
    ,   client_id : String(req.body?.client_id ?? '')
    ,   content   : String(req.body?.content ?? '')
    });

    //created is false when this is a retry: do not deliver it twice
    if (result.created) deliver_message(result.message);
    res.status(result.created ? 201 : 200).json(result.message);
}));

router.get('/api/events', handle((req, res) => {
    const { user_id, token } = require_session(req);
    add_stream(user_id, token, res);
}));

router.get('/api/stats', handle((req, res) => {
    require_session(req);
    res.json(build_stats());
}));

/*
---MANAGE CHATROOMS AND MESSAGES---
*/
function notify(chatroom_id : number, event : string, data : unknown) : void {
    const members = prepSQL('get_chatroom_members.sql').all({ chatroom_id }) as { user_id : number }[];
    members.forEach(member => send_to_user(member.user_id, event, data));
}

router.patch('/api/chatrooms/:id', handle((req, res) => {
    const { token, user } = require_session(req);
    const id = Number(req.params.id);
    edit_chatroom(user.username, token, id, { name : req.body?.name, bio : req.body?.bio });
    notify(id, 'rooms_changed', {});
    res.json({ ok : true });
}));

router.put('/api/chatrooms/:id/admins', handle((req, res) => {
    const { token, user } = require_session(req);
    const id = Number(req.params.id);
    set_chatroom_admin(user.username, token, id, String(req.body?.username ?? ''), req.body?.admin ? 1 : 0);
    notify(id, 'rooms_changed', {});
    res.json({ ok : true });
}));

router.delete('/api/chatrooms/:id', handle((req, res) => {
    const { token, user } = require_session(req);
    const id = Number(req.params.id);
    //read the members before they are deleted with the room
    const members = prepSQL('get_chatroom_members.sql').all({ chatroom_id : id }) as { user_id : number }[];
    delete_chatroom(user.username, token, id);
    members.forEach(member => send_to_user(member.user_id, 'rooms_changed', {}));
    io.socketsLeave(`chatroom:${id}`);
    res.json({ ok : true });
}));

//only the sender may change a message
function own_message(req : Request) : MessageDetails {
    const { user_id } = require_session(req);
    const message = prepSQL('get_message_details.sql')
        .get({ message_id : Number(req.params.id) }) as MessageDetails | undefined;
    if (!message || message.sender_id !== user_id) throw new HttpError(403, 'Not your message.');
    require_member(message.chatroom_id, user_id);
    return message;
}

router.patch('/api/messages/:id', handle((req, res) => {
    const { message_id, chatroom_id } = own_message(req);
    const content = String(req.body?.content ?? '').trim();
    if (!content) throw new HttpError(400, 'Message cannot be empty.');
    edit_message({ message_id, new_content : content });
    notify(chatroom_id, 'message_changed', { message_id, chatroom_id, content });
    res.json({ ok : true });
}));

router.delete('/api/messages/:id', handle((req, res) => {
    const { message_id, chatroom_id } = own_message(req);
    delete_message({ message_id });
    notify(chatroom_id, 'message_changed', { message_id, chatroom_id, content : null });
    res.json({ ok : true });
}));
