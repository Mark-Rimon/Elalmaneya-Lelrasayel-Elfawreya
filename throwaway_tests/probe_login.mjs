const API_URL = process.env.API_URL ?? 'http://localhost:3000';

const username = 'mark-rimon';
const password = 'Mark_12345';

if (!username || !password) {
    throw new Error('Set TEST_USERNAME and TEST_PASSWORD first.');
}

async function testLogin() {
    console.log(`Testing POST ${API_URL}/login`);

    const response = await fetch(`${API_URL}/login`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ username, password })
    });

    const body = await response.text();
    const cookies = response.headers.getSetCookie();

    console.log('\n--- Response ---');
    console.log('Status:', response.status);
    console.log('Body:', body);

    console.log('\n--- Cookies ---');

    const rememberMe = cookies.find(
        cookie => cookie.startsWith('remember_me=')
    );

    if (!rememberMe) {
        throw new Error('remember_me cookie was not issued!');
    }

    // Don't print the actual authentication token.
    const attributes = rememberMe.split(';').slice(1);

    console.log('Cookie issued: YES');
    console.log('Attributes:', attributes);

    console.log('\n--- Assertions ---');

    console.assert(response.ok, 'Login request failed');
    console.assert(
        /httponly/i.test(rememberMe),
        'Cookie is not HttpOnly'
    );
    console.assert(
        /samesite=lax/i.test(rememberMe),
        'SameSite is not Lax'
    );

    if (!response.ok) {
        throw new Error(`Login failed with HTTP ${response.status}`);
    }

    console.log('\nLogin test passed!');
}

testLogin().catch(error => {
    console.error('\nLogin test failed:', error.message);
    process.exitCode = 1;
});
