module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.changeColumn('ganado', 'sexo', {
      type: Sequelize.ENUM('macho', 'hembra'),
      allowNull: true,
    });
  },

  down: async (queryInterface, Sequelize) => {
    const [rows] = await queryInterface.sequelize.query(
      'SELECT COUNT(*) AS cantidad FROM ganado WHERE sexo IS NULL'
    );
    if (Number(rows[0].cantidad) > 0) {
      throw new Error('No se puede volver obligatorio el sexo mientras haya animales sin sexo especificado');
    }

    await queryInterface.changeColumn('ganado', 'sexo', {
      type: Sequelize.ENUM('macho', 'hembra'),
      allowNull: false,
    });
  },
};
