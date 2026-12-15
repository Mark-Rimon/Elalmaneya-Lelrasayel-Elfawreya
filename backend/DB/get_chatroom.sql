-- One chatroom's public details
SELECT chatroom_id, name, bio
FROM Chatroom
WHERE chatroom_id = @chatroom_id;
