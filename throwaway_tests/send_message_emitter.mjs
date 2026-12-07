//Hello, this is throwaway test code

/*
this test function runs independently from the frontend
so it requires reinitiallising the socket here
*/
import { io } from 'socket.io-client'

const PORT = 3000; //backend port
export const socket = io(`http://localhost:${PORT}`); //connect to backend thru local host
/*
since frontend socket is already defined PROPERLY in socket.ts
frontend guys don't gotta worry about this
*/

//This singular line is the actual test, in a working demo a button click on the web page will run this
socket.emit('send_message', {sender_id : 1, chatroom_id : 1, content: 'Hello World!'});
//Emit a send_message request from the client side that the server will listen to and respond accordingly
//I think it is very self explanatory what send_message this does