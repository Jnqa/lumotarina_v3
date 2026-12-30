const express = require('express');
const router = express.Router();
router.use(express.json());
const { requireAuth, requireOwner } = require('./auth');
const { privateProfile, profilePatch } = require('./security');
const { getUserProfile, updateUserProfile, deleteUserProfile } = require('./firebase');

router.get('/:id', requireAuth, requireOwner('id'), async (req, res) => {
  try {
    const user = await getUserProfile(req.params.id);
    if (!user) return res.json({
      displayName: 'Новый пользователь', color: '#888', profilePicture: '/profile_picture.jpg',
      achievements: [], lucoins: 0, role: 'user', stats: {}, subscriptions: [], subscribers: [], username: '',
    });
    res.json(privateProfile(user));
  } catch { res.status(500).json({ error: 'Server error' }); }
});

async function saveProfile(req, res) {
  const patch = profilePatch(req.body);
  if (!patch) return res.status(400).json({ error: 'Invalid profile fields' });
  try {
    // Never replace the complete account record: preserve passwordHash and server-owned fields.
    await updateUserProfile(req.params.id, patch);
    res.json({ success: true });
  } catch { res.status(500).json({ error: 'Server error' }); }
}

router.post('/:id', requireAuth, requireOwner('id'), saveProfile);
router.patch('/:id', requireAuth, requireOwner('id'), saveProfile);

router.delete('/:id', requireAuth, requireOwner('id'), async (req, res) => {
  try {
    await deleteUserProfile(req.params.id);
    res.json({ success: true });
  } catch { res.status(500).json({ error: 'Server error' }); }
});

module.exports = router;
