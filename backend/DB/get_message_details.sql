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
WHERE Message.message_id = @message_id;