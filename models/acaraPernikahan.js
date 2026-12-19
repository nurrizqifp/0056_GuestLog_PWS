module.exports = (sequelize, DataTypes) => {
  const AcaraPernikahan = sequelize.define(
    "AcaraPernikahan",
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      kategori_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      mempelai_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      nama_acara: {
        type: DataTypes.STRING(100),
        allowNull: false,
      },
      nama_mempelai: {
        type: DataTypes.STRING(120),
        allowNull: false,
      },
      tanggal: {
        type: DataTypes.DATEONLY,
        allowNull: false,
      },
      waktu: {
        type: DataTypes.STRING(20),
        allowNull: false,
      },
      lokasi: {
        type: DataTypes.STRING(120),
        allowNull: false,
      },
      alamat: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      deskripsi: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      status: {
        type: DataTypes.STRING(10),
        allowNull: false,
        defaultValue: "AKTIF",
        validate: {
          isIn: [["AKTIF", "ARSIP"]],
        },
      },
    },
    {
      tableName: "acara_pernikahan",
      timestamps: true,
      underscored: true,
    }
  );

  AcaraPernikahan.associate = (models) => {
    AcaraPernikahan.belongsTo(models.KategoriAcara, {
      foreignKey: "kategori_id",
      as: "kategori",
    });
    AcaraPernikahan.belongsTo(models.User, {
      foreignKey: "mempelai_id",
      as: "mempelai",
    });
    AcaraPernikahan.hasMany(models.KehadiranTamu, {
      foreignKey: "acara_id",
      as: "kehadiran",
    });
  };

  return AcaraPernikahan;
};
