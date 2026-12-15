/*
=========================================================================
---REALTIME---
Delivers events to clients over BOTH application-layer protocols:
  1. Socket.IO (WebSocket): named events, acknowledged sends
  2. HTTP + Server-Sent Events (SSE): POST to send, one long-lived GET to receive
A message sent with either protocol reaches clients using either one.
=========================================================================
*/
import type { Response       } from 'express';
import type { Socket         } from 'socket.io';
import { io                  } from './definition.js';
import { prepSQL             } from './handleSQL.js';
import type { MessageDetails } from './interfaces.js';

type Stream = { user_id : number, token : string, res : Response };

//every open SSE connection
const streams = new Set<Stream>();

//times of recent new messages, used for "messages per second"
const recent : number[] = [];
const RATE_WINDOW_MS = 10_000;

//SSE wire format: "event: <name>\ndata: <json>\n\n"
function write(stream : Stream, event : string, data : unknown) : void {
    stream.res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export function add_stream(user_id : number, token : string, res : Response) : void {
    const stream : Stream = { user_id, token, res };

    res.writeHead(200, {
        'Content-Type'  : 'text/event-stream'
    ,   'Cache-Control' : 'no-cache'
    ,   'Connection'    : 'keep-alive'
    });
    res.write('retry: 2000\n\n'); //browser reconnects 2 seconds after a drop
    streams.add(stream);

    //comment line every 15 s so a dead connection is noticed
    const heartbeat = setInterval(() => res.write(': ping\n\n'), 15_000);

    //a closed phone only removes its own entry, everyone else is unaffected
    res.on('close', () => {
        clearInterval(heartbeat);
        streams.delete(stream);
    });
}

//used on logout: close this session's stream, or all of the user's streams
export function close_streams(user_id : number, token? : string) : void {
    for (const stream of streams) {
        if (stream.user_id === user_id && (token === undefined || stream.token === token)) {
            streams.delete(stream);
            stream.res.end();
        }
    }
}

export function send_to_user(user_id : number, event : string, data : unknown) : void {
    io.to(`user:${user_id}`).emit(event, data);
    for (const stream of streams) {
        if (stream.user_id === user_id) write(stream, event, data);
    }
}

//send a new message to every member of its chatroom
export function deliver_message(message : MessageDetails, sender_socket? : Socket) : void {
    recent.push(Date.now());
    const room = `chatroom:${message.chatroom_id}`;

    //the sending socket already gets the message in its acknowledgement
    if (sender_socket) sender_socket.to(room).emit('new_message', message);
    else io.to(room).emit('new_message', message);

    for (const stream of streams) {
        const member = prepSQL('check_chatroom_membership.sql').get({
            chatroom_id : message.chatroom_id,
            member_id   : stream.user_id
        });
        if (member) write(stream, 'new_message', message);
    }
}

export function build_stats() {
    const sockets = io.of('/').sockets;
    const memory  = process.memoryUsage();
    const now     = Date.now();

    while (recent.length > 0 && now - recent[0]! > RATE_WINDOW_MS) recent.shift();

    const user_ids = new Set<number>([
        ...[...sockets.values()].map(socket => socket.data.user_id as number)
    ,   ...[...streams].map(stream => stream.user_id)
    ]);

    const { total } = prepSQL('count_messages.sql').get() as { total : number };

    return {
        active_connections : sockets.size + streams.size,
        connected_sockets  : sockets.size,
        sse_connections    : streams.size,
        connected_users    : user_ids.size,
        total_messages     : total,
        messages_per_sec   : Number((recent.length / (RATE_WINDOW_MS / 1000)).toFixed(2)),
        uptime_s           : Math.floor(process.uptime()),
        uptime_seconds     : Math.floor(process.uptime()),
        memory_usage_mb    : {
            rss        : Number((memory.rss / 1024 ** 2).toFixed(2)),
            heap_used  : Number((memory.heapUsed / 1024 ** 2).toFixed(2)),
            heap_total : Number((memory.heapTotal / 1024 ** 2).toFixed(2))
        },
        timestamp : new Date().toISOString()
    };
}

//push the statistics to everyone once a second
export function broadcast_stats() : void {
    const stats = build_stats();
    io.emit('server_stats', stats);
    for (const stream of streams) write(stream, 'server_stats', stats);
}
