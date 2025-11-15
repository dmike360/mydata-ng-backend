const passport = require('passport');
const LocalStrategy = require('passport-local').Strategy;

// 🧠 Dummy test user (for development)
const users = [
  { id: 1, email: 'admin@example.com', password: 'password123' },
  { id: 2, email: 'test@example.com', password: 'test1234' },
];

// Configure local strategy using email instead of username
passport.use(
  new LocalStrategy({ usernameField: 'email' }, (email, password, done) => {
    const user = users.find(
      (u) => u.email === email && u.password === password
    );
    if (!user) {
      return done(null, false, { message: 'Invalid credentials' });
    }
    return done(null, user);
  })
);

passport.serializeUser((user, done) => done(null, user.id));

passport.deserializeUser((id, done) => {
  const user = users.find((u) => u.id === id);
  done(null, user || false);
});

module.exports = passport;

