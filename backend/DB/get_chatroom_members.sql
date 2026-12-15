-- Public details of everyone in a chatroom (never the password hash)
SELECT U.user_id, U.username, U.nickname, U.bio
FROM ChatroomMembers M
JOIN User U ON U.user_id = M.member_id
WHERE M.chatroom_id = @chatroom_id
ORDER BY U.username;
