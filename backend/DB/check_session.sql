-- check if a session exists with this token
SELECT user_id
FROM Session
WHERE token = @token