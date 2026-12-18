module.exports = (sequelize, DataTypes) => {
  const KategoriAcara = sequelize.define(
    "KategoriAcara",
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      nama_kategori: {
        type: DataTypes.STRING(50),
        allowNull: false,
        unique: true,
      },
      deskripsi: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
    },
    {
      tableName: "kategori_acara",
      timestamps: true,
      underscored: true,
    }
  );

  KategoriAcara.associate = (models) => {
    KategoriAcara.hasMany(models.AcaraPernikahan, {
      foreignKey: "kategori_id",
      as: "acara",
    });
  };

  return KategoriAcara;
};
