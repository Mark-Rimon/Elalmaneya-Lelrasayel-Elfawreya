-- Public details of one user
SELECT user_id, username, nickname, bio
FROM User
WHERE user_id = @user_id;
