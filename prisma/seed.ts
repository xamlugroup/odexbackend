import { PrismaClient, UserRole, RestaurantStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // Create super admin
  const adminPassword = await bcrypt.hash('Admin@2025!', 12);
  const admin = await prisma.user.upsert({
    where: { email: 'admin@odex.click' },
    update: {},
    create: {
      email: 'admin@odex.click',
      passwordHash: adminPassword,
      role: UserRole.SUPER_ADMIN,
      isEmailVerified: true,
      profile: {
        create: {
          firstName: 'ODEX',
          lastName: 'Admin',
        },
      },
    },
  });
  console.log('✅ Admin created:', admin.email);

  // Create demo restaurant owner
  const ownerPassword = await bcrypt.hash('Demo@2025!', 12);
  const owner = await prisma.user.upsert({
    where: { email: 'demo@odex.click' },
    update: {},
    create: {
      email: 'demo@odex.click',
      passwordHash: ownerPassword,
      role: UserRole.RESTAURANT_OWNER,
      isEmailVerified: true,
      profile: {
        create: {
          firstName: 'Ndeye',
          lastName: 'Diallo',
        },
      },
    },
  });
  console.log('✅ Demo owner created:', owner.email);

  // Create demo restaurant
  const restaurant = await prisma.restaurant.upsert({
    where: { slug: 'chez-ndeye' },
    update: {},
    create: {
      ownerId: owner.id,
      name: 'Chez Ndeye',
      slug: 'chez-ndeye',
      description: 'Authentic Senegalese cuisine in the heart of Dakar. Famous for our Thiéboudienne and Yassa.',
      phone: '+221771234567',
      email: 'chezndeye@odex.click',
      address: 'Plateau, Dakar',
      city: 'Dakar',
      status: RestaurantStatus.ACTIVE,
      isOpen: true,
    },
  });
  console.log('✅ Demo restaurant created:', restaurant.name);

  // Create tables
  const tableNumbers = ['1', '2', '3', '4', '5', '6', '7'];
  for (const number of tableNumbers) {
    const existing = await prisma.table.findFirst({
      where: { restaurantId: restaurant.id, number },
    });
    if (!existing) {
      await prisma.table.create({
        data: {
          restaurantId: restaurant.id,
          number,
          capacity: number === '7' ? 8 : 4,
          name: number === '7' ? 'Grande Table' : undefined,
        },
      });
    }
  }
  console.log('✅ Tables created');

  // Create menu categories
  const categories = [
    { name: 'Plats Principaux', nameWolof: 'Beneen Jën', sortOrder: 0 },
    { name: 'Entrées', nameWolof: 'Kanam Jën', sortOrder: 1 },
    { name: 'Boissons', nameWolof: 'Yëre', sortOrder: 2 },
    { name: 'Desserts', sortOrder: 3 },
  ];

  const createdCategories: Record<string, string> = {};
  for (const cat of categories) {
    const existing = await prisma.menuCategory.findFirst({
      where: { restaurantId: restaurant.id, name: cat.name },
    });
    const category = existing || await prisma.menuCategory.create({
      data: { restaurantId: restaurant.id, ...cat },
    });
    createdCategories[cat.name] = category.id;
  }
  console.log('✅ Categories created');

  // Create menu items
  const menuItems = [
    {
      category: 'Plats Principaux',
      name: 'Thiéboudienne',
      nameWolof: 'Ceebu Jën',
      description: 'Le plat national sénégalais. Riz au poisson avec légumes.',
      price: 3500,
      isPopular: true,
      prepTime: 25,
    },
    {
      category: 'Plats Principaux',
      name: 'Yassa Poulet',
      description: 'Poulet mariné aux oignons et citron, servi avec riz.',
      price: 3000,
      isPopular: true,
      prepTime: 20,
    },
    {
      category: 'Plats Principaux',
      name: 'Mafé Boeuf',
      description: 'Ragoût de boeuf à la pâte d\'arachide. Saveurs riches et profondes.',
      price: 3500,
      prepTime: 30,
    },
    {
      category: 'Plats Principaux',
      name: 'Thiou Agneau',
      description: 'Agneau mijoté avec sauce tomate et légumes.',
      price: 4000,
      prepTime: 35,
    },
    {
      category: 'Entrées',
      name: 'Accras de Crevettes',
      description: 'Beignets de crevettes croustillants, sauce pimentée.',
      price: 1500,
      prepTime: 10,
    },
    {
      category: 'Entrées',
      name: 'Salade Sénégalaise',
      description: 'Salade fraîche avec avocat, crevettes et mangue.',
      price: 1800,
      isVegan: false,
      prepTime: 8,
    },
    {
      category: 'Boissons',
      name: 'Bissap',
      description: 'Jus d\'hibiscus traditionnel, légèrement sucré.',
      price: 500,
      isVegan: true,
      prepTime: 2,
    },
    {
      category: 'Boissons',
      name: 'Bouye',
      description: 'Jus de pain de singe (baobab), riche en vitamines.',
      price: 600,
      isVegan: true,
      prepTime: 2,
    },
    {
      category: 'Boissons',
      name: 'Eau Minérale',
      price: 300,
      prepTime: 1,
    },
    {
      category: 'Desserts',
      name: 'Thiakry',
      description: 'Dessert à base de couscous de mil, yaourt et sucre.',
      price: 800,
      prepTime: 5,
    },
  ];

  for (const item of menuItems) {
    const categoryId = createdCategories[item.category];
    const existing = await prisma.menuItem.findFirst({
      where: { restaurantId: restaurant.id, name: item.name },
    });
    if (!existing) {
      const { category: _cat, ...itemData } = item;
      await prisma.menuItem.create({
        data: { restaurantId: restaurant.id, categoryId, ...itemData },
      });
    }
  }
  console.log('✅ Menu items created');

  console.log('\n🎉 Seed complete!');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('Admin:    admin@odex.click / Admin@2025!');
  console.log('Demo:     demo@odex.click  / Demo@2025!');
  console.log('Restaurant: Chez Ndeye (slug: chez-ndeye)');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
