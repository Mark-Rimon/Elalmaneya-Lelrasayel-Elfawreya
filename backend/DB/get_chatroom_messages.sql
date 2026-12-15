-- History / offline sync: messages of one chatroom newer than @after_id, oldest first.
-- @max_rows = -1 means "no limit" (SQLite), so a reconnecting phone never loses any.
SELECT * FROM (
    SELECT
        Message.message_id
    ,   Message.sender_id
    ,   Message.client_id
    ,   Message.content
    ,   User.username
    ,   User.nickname
    ,   MessageExchange.chatroom_id
    ,   MessageExchange.exchange_date
    ,   MessageExchange.exchange_time
    FROM Message
    JOIN MessageExchange
        ON MessageExchange.message_id = Message.message_id
    LEFT JOIN User
        ON User.user_id = Message.sender_id
    WHERE MessageExchange.chatroom_id = @chatroom_id
    AND Message.message_id > @after_id
    ORDER BY Message.message_id DESC
    LIMIT @max_rows
)
ORDER BY message_id;
