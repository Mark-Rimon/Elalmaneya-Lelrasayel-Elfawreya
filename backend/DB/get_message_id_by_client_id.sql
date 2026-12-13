SELECT message_id
FROM Message
WHERE sender_id = @sender_id
AND client_id = @client_id;