-- One chatroom's public details
SELECT chatroom_id, name, bio,
    (SELECT creator_id FROM ChatroomCreation C WHERE C.chatroom_id = Chatroom.chatroom_id) AS creator_id
FROM Chatroom
WHERE chatroom_id = @chatroom_id;
